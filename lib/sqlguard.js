// Validador de SQL generado por el modelo. Es una segunda defensa: la principal
// es el rol de base de datos de solo lectura con SELECT únicamente sobre "vehiculos".
import { TABLA } from './schema.js';

const MAX_LARGO = 4000;
const PROHIBIDAS = [
  'insert', 'update', 'delete', 'drop', 'alter', 'create', 'truncate', 'grant', 'revoke',
  'copy', 'call', 'do', 'execute', 'vacuum', 'analyze', 'set', 'reset', 'listen', 'notify',
  'lock', 'into', 'comment', 'refresh', 'merge', 'prepare', 'deallocate', 'declare', 'fetch',
  'show', 'explain', 'begin', 'commit', 'rollback', 'savepoint', 'security', 'pg_sleep',
];
const PELIGROSOS = /(pg_|information_schema|current_setting|set_config|dblink|lo_import|lo_export|txid_|version\s*\(|current_user|session_user|inet_|generate_series\s*\(\s*1\s*,\s*\d{7,})/;

function limpiar(sql) {
  // Quita comentarios y reemplaza literales por '' para analizar solo la estructura.
  let s = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  s = s.replace(/'(?:[^']|'')*'/g, "''");
  return s;
}

export function validarSQL(sqlOriginal) {
  if (typeof sqlOriginal !== 'string' || !sqlOriginal.trim()) return { ok: false, motivo: 'SQL vacío' };
  if (sqlOriginal.length > MAX_LARGO) return { ok: false, motivo: 'SQL demasiado largo' };
  let sql = limpiar(sqlOriginal).trim().replace(/;+\s*$/, '');
  if (sql.includes(';')) return { ok: false, motivo: 'Solo se permite una sentencia' };
  const bajo = sql.toLowerCase();
  if (!/^(select|with)\b/.test(bajo)) return { ok: false, motivo: 'Solo se permiten consultas SELECT' };
  if (bajo.includes('"')) return { ok: false, motivo: 'No se permiten identificadores entre comillas' };
  if (PELIGROSOS.test(bajo)) return { ok: false, motivo: 'Función o esquema no permitido' };
  for (const p of PROHIBIDAS) {
    if (new RegExp(`\\b${p}\\b`).test(bajo)) return { ok: false, motivo: `Palabra no permitida: ${p}` };
  }
  // Tablas: todo FROM/JOIN debe apuntar a "vehiculos", a un CTE propio o a una subconsulta.
  const ctes = new Set();
  for (const m of bajo.matchAll(/(?:\bwith|,)\s+([a-z_][a-z0-9_]*)\s+as\s*\(/g)) ctes.add(m[1]);
  // EXTRACT(year FROM col) y SUBSTRING(col FROM n FOR m) usan FROM sin ser una tabla.
  const sinFuncs = bajo.replace(/\bextract\s*\(\s*[a-z]+\s+from\b/g, 'extract(x,').replace(/\bsubstring\s*\(([^()]*?)\s+from\b/g, 'substring($1,');
  for (const m of sinFuncs.matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_.]*|\()/g)) {
    const t = m[1];
    if (t === '(') continue;
    if (t !== TABLA && !ctes.has(t)) return { ok: false, motivo: `Tabla no permitida: ${t}` };
  }
  return { ok: true, sql: sqlOriginal.trim().replace(/;+\s*$/, '') };
}

// Envuelve la consulta para limitar siempre el tamaño de la respuesta.
export function conLimite(sql, max = 200) {
  return `select * from (${sql}) as _r limit ${max}`;
}
