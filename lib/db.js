import pg from 'pg';
import { validarSQL, conLimite } from './sqlguard.js';

let pool;
let poolRO;

function crear(url) {
  return new pg.Pool({
    connectionString: url,
    max: 3,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 8000,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
  });
}

export function getPool() {
  if (!pool) pool = crear(process.env.DATABASE_URL);
  return pool;
}
// Rol de solo lectura para consultas del chat (si no hay, usa el principal con transacción READ ONLY).
export function getPoolRO() {
  const url = process.env.DATABASE_URL_RO || process.env.DATABASE_URL;
  if (!poolRO) poolRO = crear(url);
  return poolRO;
}

// Ejecuta el SQL del modelo: validado, solo lectura, con timeout y límite de filas.
// "cliente" permite inyectar un cliente de prueba (tests con PGlite).
export async function consultar(sql, cliente) {
  const v = validarSQL(sql);
  if (!v.ok) return { error: v.motivo };
  const final = conLimite(v.sql);
  const propio = !cliente;
  const c = cliente || (await getPoolRO().connect());
  try {
    await c.query('begin read only');
    await c.query("set local statement_timeout = '5000'");
    const r = await c.query(final);
    await c.query('rollback');
    return { filas: r.rows, truncado: r.rows.length >= 200 };
  } catch (e) {
    try { await c.query('rollback'); } catch {}
    return { error: String(e.message || e).slice(0, 300) };
  } finally {
    if (propio) c.release();
  }
}

// Tope diario global de consultas (protege la cuota y el costo).
export async function registrarUso(max) {
  const p = getPool();
  const q = `insert into uso (dia, n) values (current_date, 1)
     on conflict (dia) do update set n = uso.n + 1 returning n`;
  try {
    return (await p.query(q)).rows[0].n <= max;
  } catch (e) {
    if (e.code !== '42P01') throw e; // la tabla aún no existe: crearla y reintentar
    await p.query('create table if not exists uso (dia date primary key, n integer not null default 0)');
    return (await p.query(q)).rows[0].n <= max;
  }
}
