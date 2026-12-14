import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { promptSistema } from './prompt.js';
import { consultar } from './db.js';

const HERRAMIENTAS = [{
  functionDeclarations: [{
    name: 'consultar_sql',
    description: 'Ejecuta un SELECT de PostgreSQL de solo lectura sobre la tabla vehiculos y devuelve las filas.',
    parameters: {
      type: Type.OBJECT,
      properties: { sql: { type: Type.STRING, description: 'Una sola sentencia SELECT sobre vehiculos' } },
      required: ['sql'],
    },
  }],
}];

const MAX_RONDAS = 4;

// Generador que emite pedazos de texto. "ejecutar" y "ai" son inyectables para pruebas.
export async function* responder(historial, { ai, ejecutar = consultar, modelo } = {}) {
  const cliente = ai || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 40000 } });
  const model = modelo || process.env.MODELO || 'gemini-3.5-flash-lite';
  const contents = historial.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }));

  for (let ronda = 0; ronda <= MAX_RONDAS; ronda++) {
    const ultima = ronda === MAX_RONDAS; // vuelta final sin herramientas: obliga a redactar la respuesta
    const stream = await cliente.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction: promptSistema(),
        ...(ultima ? {} : { tools: HERRAMIENTAS }),
        maxOutputTokens: 1500,
        temperature: 0.1,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const partes = [];
    let hayTexto = false;
    const llamadas = [];
    for await (const chunk of stream) {
      for (const p of chunk.candidates?.[0]?.content?.parts || []) {
        partes.push(p);
        if (p.functionCall) llamadas.push(p.functionCall);
        else if (p.text && !p.thought) { hayTexto = true; yield p.text; }
      }
    }
    if (!llamadas.length) { if (ultima && !hayTexto) break; return; }
    if (ultima) break;
    contents.push({ role: 'model', parts: partes });
    const respuestas = [];
    for (const l of llamadas) {
      const r = await ejecutar(l.args?.sql);
      console.log('SQL', JSON.stringify(l.args?.sql), r.error ? 'ERROR ' + r.error : `${r.filas.length} filas`);
      respuestas.push({ functionResponse: { name: l.name, response: r } });
    }
    contents.push({ role: 'user', parts: respuestas });
  }
  yield '\n\nNo pude completar la consulta. Probá reformular la pregunta.';
}
