// Pruebas con Postgres en memoria (PGlite) y el Excel real. Se saltean si no está el archivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { leerExcel, cargarFilas } from '../lib/ingest.js';
import { consultar } from '../lib/db.js';
import { validarSQL } from '../lib/sqlguard.js';

const XLSX = process.env.XLSX_PATH;
const hay = XLSX && fs.existsSync(XLSX);

// Adaptador: PGlite con la misma interfaz mínima que un cliente pg.
async function nuevaBase() {
  const db = new PGlite();
  return { query: (s, p) => db.query(s, p), db };
}

test('ingesta: carga todas las filas del Excel real', { skip: !hay }, async () => {
  const filas = await leerExcel(XLSX);
  assert.ok(filas.length > 1000);
  globalThis.__filas = filas;
  const c = await nuevaBase();
  await cargarFilas(c, filas);
  const r = await c.query('select count(*)::int n, count(distinct vin)::int v from vehiculos');
  assert.equal(r.rows[0].n, filas.length);
  assert.equal(r.rows[0].v, filas.length);
  globalThis.__c = c; // reutilizado por los tests siguientes
});

test('consulta: conteo por país del SQL coincide con el conteo directo del Excel', { skip: !hay }, async () => {
  const r = await consultar("select pais, count(*)::int n from vehiculos group by pais order by n desc", globalThis.__c);
  assert.ok(!r.error, r.error);
  const esperado = {};
  for (const f of globalThis.__filas) esperado[f[3]] = (esperado[f[3]] || 0) + 1; // columna 3 = país
  const m = Object.fromEntries(r.filas.map((x) => [x.pais, x.n]));
  assert.deepEqual(m, esperado);
});

test('consulta: búsqueda por VIN devuelve el vehículo y sus fechas', { skip: !hay }, async () => {
  const fila = globalThis.__filas[0]; // columnas: 3 país, 4 vin, 17 fecha facturación
  const r = await consultar(`select pais, fecha_facturacion::text f from vehiculos where vin = '${fila[4]}'`, globalThis.__c);
  assert.equal(r.filas.length, 1);
  assert.equal(r.filas[0].pais, fila[3]);
  assert.equal(r.filas[0].f, fila[17]);
});

test('seguridad: el SQL peligroso es rechazado', () => {
  const malos = [
    'drop table vehiculos', 'delete from vehiculos', 'select 1; drop table vehiculos',
    'select * from pg_shadow', 'select * from information_schema.tables', 'select * from uso',
    "select pg_sleep(10)", "select * from vehiculos; select 1", 'update vehiculos set pais = 1',
    "select current_setting('server_version')", 'select * into x from vehiculos', 'copy vehiculos to stdout',
    'select * from vehiculos v join pg_class c on true', 'select "pais" from vehiculos',
    "with x as (select 1) select * from pg_roles",
  ];
  for (const s of malos) assert.equal(validarSQL(s).ok, false, `debía rechazar: ${s}`);
});

test('seguridad: SQL legítimo es aceptado', () => {
  const buenos = [
    "select count(*) from vehiculos where pais ilike 'uruguay'",
    "select version, count(*) from vehiculos group by version order by 2 desc",
    "with t as (select pais, count(*) n from vehiculos group by pais) select * from t order by n desc",
    "select * from vehiculos where fecha_facturacion is null limit 10;",
    "select pais from vehiculos where opciones ilike '%drop%'", // palabra dentro de un literal
  ];
  for (const s of buenos) assert.equal(validarSQL(s).ok, true, `debía aceptar: ${s}`);
});

test('seguridad: transacción read only impide escribir aunque el validador falle', { skip: !hay }, async () => {
  const c = globalThis.__c;
  await c.query('begin read only');
  await assert.rejects(c.query("insert into vehiculos (vin) values ('x')"));
  await c.query('rollback');
});

test('guard: EXTRACT y SUBSTR se aceptan, una tabla ajena sigue rechazada', () => {
  assert.equal(validarSQL("select count(*) from vehiculos where extract(year from fecha_lanzamiento) = 2027").ok, true);
  assert.equal(validarSQL("select count(*) from vehiculos where substr(vin,4,3) = 'ABC'").ok, true);
  assert.equal(validarSQL("select extract(year from fecha_lanzamiento) from usuarios").ok, false);
  assert.equal(validarSQL("select 1 from vehiculos where extract(year from fecha_lanzamiento) = 2027 and 1 in (select 1 from pg_user)").ok, false);
});
