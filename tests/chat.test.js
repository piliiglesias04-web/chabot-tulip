import test from 'node:test';
import assert from 'node:assert/strict';
import { responder } from '../lib/chat.js';

// Gemini simulado: 1ª ronda pide un SQL, 2ª ronda responde con el resultado.
function iaFalsa(rondas) {
  let i = 0;
  const llamadas = [];
  return {
    llamadas,
    models: {
      async generateContentStream(args) {
        llamadas.push(args);
        const partes = rondas[i++];
        return (async function* () { yield { candidates: [{ content: { parts: partes } }] }; })();
      },
    },
  };
}

test('ronda con herramienta: ejecuta el SQL y devuelve la respuesta final', async () => {
  const ia = iaFalsa([
    [{ functionCall: { name: 'consultar_sql', args: { sql: 'select count(*) n from vehiculos' } } }],
    [{ text: 'Hay ' }, { text: '17125 vehículos.' }],
  ]);
  const ejecutadas = [];
  const out = [];
  for await (const t of responder([{ role: 'user', text: '¿cuántos?' }], {
    ai: ia, modelo: 'm', ejecutar: async (sql) => { ejecutadas.push(sql); return { filas: [{ n: 17125 }] }; },
  })) out.push(t);
  assert.deepEqual(ejecutadas, ['select count(*) n from vehiculos']);
  assert.equal(out.join(''), 'Hay 17125 vehículos.');
  const segunda = ia.llamadas[1].contents;
  assert.equal(segunda.at(-1).parts[0].functionResponse.response.filas[0].n, 17125);
});

test('error de SQL se devuelve al modelo para que corrija', async () => {
  const ia = iaFalsa([
    [{ functionCall: { name: 'consultar_sql', args: { sql: 'select x' } } }],
    [{ functionCall: { name: 'consultar_sql', args: { sql: 'select 1' } } }],
    [{ text: 'ok' }],
  ]);
  let n = 0;
  const out = [];
  for await (const t of responder([{ role: 'user', text: 'x' }], {
    ai: ia, modelo: 'm', ejecutar: async () => (n++ === 0 ? { error: 'column x does not exist' } : { filas: [{ '?column?': 1 }] }),
  })) out.push(t);
  assert.equal(out.join(''), 'ok');
  assert.equal(ia.llamadas.length, 3);
});

test('tope de rondas: no entra en bucle infinito', async () => {
  const pide = [{ functionCall: { name: 'consultar_sql', args: { sql: 'select 1' } } }];
  const ia = iaFalsa([pide, pide, pide, pide, pide]);
  const out = [];
  for await (const t of responder([{ role: 'user', text: 'x' }], { ai: ia, modelo: 'm', ejecutar: async () => ({ filas: [] }) })) out.push(t);
  assert.equal(ia.llamadas.length, 5);
  assert.match(out.join(''), /No pude completar/);
});

test('tras 4 consultas todavía hay una vuelta final para redactar la respuesta', async () => {
  const pide = [{ functionCall: { name: 'consultar_sql', args: { sql: 'select 1' } } }];
  const ia = iaFalsa([pide, pide, pide, pide, [{ text: 'Respuesta final' }]]);
  const out = [];
  for await (const t of responder([{ role: 'user', text: 'x' }], { ai: ia, modelo: 'm', ejecutar: async () => ({ filas: [] }) })) out.push(t);
  assert.equal(out.join(''), 'Respuesta final');
});
