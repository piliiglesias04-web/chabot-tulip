import { cookieDe, leerToken } from '../../../lib/auth.js';
import { responder } from '../../../lib/chat.js';
import { registrarUso } from '../../../lib/db.js';

export const maxDuration = 60;

const ventanas = new Map(); // límite por IP (por instancia, mejor esfuerzo)
function limitePorIP(ip) {
  const ahora = Date.now();
  const lista = (ventanas.get(ip) || []).filter((t) => ahora - t < 10 * 60000);
  if (lista.length >= 30) return false;
  lista.push(ahora);
  ventanas.set(ip, lista);
  return true;
}

export async function POST(request) {
  if (!leerToken(cookieDe(request, 'tulip_sesion'), 'usuario')) {
    return Response.json({ error: 'No autorizado' }, { status: 401 });
  }
  const ip = (request.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  if (!limitePorIP(ip)) {
    return Response.json({ error: 'Demasiadas consultas seguidas. Esperá unos minutos.' }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const msgs = Array.isArray(body.mensajes) ? body.mensajes.slice(-8) : [];
  const limpios = msgs
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
    .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
  if (!limpios.length || limpios[limpios.length - 1].role !== 'user') {
    return Response.json({ error: 'Mensaje inválido' }, { status: 400 });
  }
  const max = Number(process.env.MAX_POR_DIA || 1500);
  try {
    if (!(await registrarUso(max))) {
      return Response.json({ error: 'Se alcanzó el límite diario de consultas. Volvé mañana.' }, { status: 429 });
    }
  } catch (e) {
    console.error('registrarUso', e.message);
  }

  const enc = new TextEncoder();
  const t0 = Date.now();
  const stream = new ReadableStream({
    async start(controller) {
      let primero = true;
      try {
        for await (const txt of responder(limpios)) {
          if (primero) { console.log('TIEMPO primer texto', Date.now() - t0, 'ms'); primero = false; }
          controller.enqueue(enc.encode(txt));
        }
        console.log('TIEMPO total', Date.now() - t0, 'ms');
      } catch (e) {
        console.error('ERROR chat', e?.status, String(e?.message).slice(0, 200));
        const msg = e?.status === 429
          ? 'Hay muchas consultas en este momento. Probá de nuevo en 1 minuto.'
          : e?.status === 503
            ? 'El modelo está saturado. Probá de nuevo en unos segundos.'
            : 'Ocurrió un error. Probá de nuevo.';
        controller.enqueue(enc.encode(msg));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
