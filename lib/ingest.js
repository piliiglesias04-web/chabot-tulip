import ExcelJS from 'exceljs';
import { COLUMNAS, TABLA, ddl } from './schema.js';

function aISO(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'object' && v.result !== undefined) return aISO(v.result);
  const d = new Date(v);
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
function aTexto(v) {
  if (v == null) return null;
  if (typeof v === 'object' && v.result !== undefined) v = v.result;
  const s = String(v).trim();
  return s === '' ? null : s;
}

// Lee un .xlsx (Buffer o ruta) y devuelve filas ya normalizadas (arrays en el orden de COLUMNAS).
export async function leerExcel(entrada) {
  const wb = new ExcelJS.Workbook();
  if (Buffer.isBuffer(entrada)) await wb.xlsx.load(entrada);
  else await wb.xlsx.readFile(entrada);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('El archivo no tiene hojas');

  // Busca la fila de encabezados (la que tiene "Numero de chassis (VIN)").
  let filaHeader = 0;
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (filaHeader) return;
    row.eachCell((cell) => {
      if (aTexto(cell.value) === 'Numero de chassis (VIN)') filaHeader = n;
    });
  });
  if (!filaHeader) throw new Error('No encontré la fila de encabezados (columna "Numero de chassis (VIN)")');

  const idx = {};
  ws.getRow(filaHeader).eachCell((cell, col) => { idx[aTexto(cell.value)] = col; });
  const faltan = COLUMNAS.filter(([orig]) => !idx[orig]).map(([orig]) => orig);
  if (faltan.length) throw new Error('Faltan columnas: ' + faltan.join(', '));

  const filas = [];
  for (let n = filaHeader + 1; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    const vin = aTexto(row.getCell(idx['Numero de chassis (VIN)']).value);
    if (!vin) continue;
    filas.push(COLUMNAS.map(([orig, , tipo]) => {
      const v = row.getCell(idx[orig]).value;
      if (tipo === 'date') return aISO(v);
      if (tipo === 'integer') { const x = Number(aTexto(v)); return Number.isFinite(x) ? x : 1; }
      return aTexto(v);
    }));
  }
  if (!filas.length) throw new Error('No hay filas de vehículos');
  return filas;
}

// Reemplaza todo el contenido de la tabla en una transacción.
export async function cargarFilas(client, filas) {
  const n = COLUMNAS.length;
  const cols = COLUMNAS.map((c) => c[1]).join(',');
  await client.query('begin');
  try {
    await client.query(ddl());
    await client.query('create table if not exists uso (dia date primary key, n integer not null default 0)');
    await client.query(`delete from ${TABLA}`);
    const LOTE = 500;
    for (let i = 0; i < filas.length; i += LOTE) {
      const trozo = filas.slice(i, i + LOTE);
      const params = [];
      const marcas = trozo.map((f, r) => {
        params.push(...f);
        return '(' + f.map((_, c) => `$${r * n + c + 1}`).join(',') + ')';
      });
      await client.query(`insert into ${TABLA} (${cols}) values ${marcas.join(',')}`, params);
    }
    await client.query(`create index if not exists vehiculos_vin_idx on ${TABLA} (vin)`);
    await client.query(`create index if not exists vehiculos_pais_idx on ${TABLA} (pais)`);
    await client.query(`alter table ${TABLA} enable row level security`);
    await client.query('alter table uso enable row level security');
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  }
  return filas.length;
}
