'use client';
import { useState, useRef, useEffect } from 'react';

const SUGERENCIAS = [
  '¿Cuántos vehículos hay por país?',
  '¿Cuántos autos están sin facturar?',
  'Buscá un vehículo por su VIN (pegalo en la pregunta)',
];

export default function Pagina() {
  const [logueado, setLogueado] = useState(false);
  const [clave, setClave] = useState('');
  const [errorLogin, setErrorLogin] = useState('');
  const [msgs, setMsgs] = useState([]);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const fin = useRef(null);

  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  async function entrar(e) {
    e.preventDefault();
    setErrorLogin('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clave }) });
    if (r.ok) { setLogueado(true); setClave(''); } else setErrorLogin('Clave incorrecta');
  }

  async function enviar(pregunta) {
    const q = (pregunta ?? texto).trim();
    if (!q || cargando) return;
    const historial = [...msgs, { role: 'user', text: q }];
    setMsgs([...historial, { role: 'assistant', text: '' }]);
    setTexto('');
    setCargando(true);
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mensajes: historial }) });
      if (r.status === 401) { setLogueado(false); return; }
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', text: j.error || 'Ocurrió un error.' }]);
        return;
      }
      const lector = r.body.getReader();
      const dec = new TextDecoder();
      let acum = '';
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        acum += dec.decode(value, { stream: true });
        setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', text: acum }]);
      }
    } catch {
      setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', text: 'No pude conectarme. Probá de nuevo.' }]);
    } finally {
      setCargando(false);
    }
  }

  if (!logueado) {
    return (
      <form className="card" onSubmit={entrar}>
        <h1>Tulip</h1>
        <input type="password" placeholder="Clave de acceso" value={clave} onChange={(e) => setClave(e.target.value)} autoFocus />
        {errorLogin && <div className="err">{errorLogin}</div>}
        <button type="submit">Entrar</button>
      </form>
    );
  }
  return (
    <main>
      <h1>Tulip — consultas de vehículos</h1>
      <div className="msgs">
        {!msgs.length && <div className="sug">{SUGERENCIAS.map((s) => <button key={s} onClick={() => enviar(s)}>{s}</button>)}</div>}
        {msgs.map((m, i) => <div key={i} className={`m ${m.role === 'user' ? 'u' : 'a'}`}>{m.text || '…'}</div>)}
        <div ref={fin} />
      </div>
      <form className="in" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <input type="text" placeholder="Preguntá sobre la base…" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} />
        <button disabled={cargando}>Enviar</button>
      </form>
    </main>
  );
}
