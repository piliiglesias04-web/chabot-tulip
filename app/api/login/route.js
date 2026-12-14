import { claveOk, crearToken, setCookie } from '../../../lib/auth.js';

export async function POST(request) {
  const { clave } = await request.json().catch(() => ({}));
  if (claveOk(clave, process.env.ADMIN_PASSWORD)) {
    const h = new Headers({ 'content-type': 'application/json' });
    h.append('set-cookie', setCookie('tulip_sesion', crearToken('admin')));
    return new Response(JSON.stringify({ ok: true, rol: 'admin' }), { headers: h });
  }
  if (claveOk(clave, process.env.CHAT_PASSWORD)) {
    const h = new Headers({ 'content-type': 'application/json' });
    h.append('set-cookie', setCookie('tulip_sesion', crearToken('usuario')));
    return new Response(JSON.stringify({ ok: true, rol: 'usuario' }), { headers: h });
  }
  await new Promise((r) => setTimeout(r, 800)); // frena fuerza bruta
  return new Response(JSON.stringify({ ok: false }), { status: 401, headers: { 'content-type': 'application/json' } });
}
