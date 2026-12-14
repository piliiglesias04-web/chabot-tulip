import { cookieDe, leerToken } from '../../../../lib/auth.js';
import { leerExcel, cargarFilas } from '../../../../lib/ingest.js';
import { getPool } from '../../../../lib/db.js';

export const maxDuration = 60;

export async function POST(request) {
  if (!leerToken(cookieDe(request, 'tulip_sesion'), 'admin')) {
    return Response.json({ error: 'No autorizado' }, { status: 401 });
  }
  const form = await request.formData().catch(() => null);
  const archivo = form?.get('archivo');
  if (!archivo || typeof archivo === 'string' || !archivo.name?.toLowerCase().endsWith('.xlsx')) {
    return Response.json({ error: 'Subí un archivo .xlsx' }, { status: 400 });
  }
  if (archivo.size > 4_000_000) {
    return Response.json({ error: 'El archivo supera 4 MB (límite de Vercel). Guardalo sin formato o dividilo.' }, { status: 413 });
  }
  try {
    const filas = await leerExcel(Buffer.from(await archivo.arrayBuffer()));
    const client = await getPool().connect();
    try {
      const n = await cargarFilas(client, filas);
      return Response.json({ ok: true, filas: n });
    } finally {
      client.release();
    }
  } catch (e) {
    return Response.json({ error: String(e.message).slice(0, 300) }, { status: 400 });
  }
}
