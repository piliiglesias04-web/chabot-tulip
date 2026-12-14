import crypto from 'node:crypto';

const DIAS = 7;

function firmar(payload) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET || '').update(payload).digest('hex');
}
function iguales(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function claveOk(ingresada, esperada) {
  if (!esperada || !ingresada) return false;
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  return iguales(h(ingresada), h(esperada));
}

export function crearToken(rol) {
  const exp = Date.now() + DIAS * 86400000;
  const payload = `${rol}.${exp}`;
  return `${payload}.${firmar(payload)}`;
}

export function leerToken(token, rolNecesario) {
  if (!token || !process.env.SESSION_SECRET) return false;
  const [rol, exp, firma] = String(token).split('.');
  if (!rol || !exp || !firma) return false;
  if (!iguales(firma, firmar(`${rol}.${exp}`))) return false;
  if (Number(exp) < Date.now()) return false;
  return rolNecesario === 'usuario' ? (rol === 'usuario' || rol === 'admin') : rol === rolNecesario;
}

export function cookieDe(request, nombre) {
  const c = request.headers.get('cookie') || '';
  const m = c.split(/;\s*/).find((x) => x.startsWith(nombre + '='));
  return m ? decodeURIComponent(m.slice(nombre.length + 1)) : '';
}

export function setCookie(nombre, valor) {
  return `${nombre}=${encodeURIComponent(valor)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS * 86400}`;
}
