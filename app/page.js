'use client';
import { useState, useRef, useEffect } from 'react';
import Markdown from './Markdown';

const SUGERENCIAS = [
  '¿Cuántos vehículos hay por país?',
  '¿Cuántos autos están sin facturar?',
  '¿Cuántos vehículos hay por modelo?',
  'Buscar un vehículo por su VIN',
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
      <div className="acceso">
        <form onSubmit={entrar}>
          <h1 className="marca">Tulip</h1>
          <p>Consultá la base de vehículos.</p>
          <input className="campo" type="password" placeholder="Clave de acceso" aria-label="Clave de acceso" value={clave} onChange={(e) => setClave(e.target.value)} autoFocus />
          {errorLogin && <div className="err" role="alert">{errorLogin}</div>}
          <button className="boton" type="submit">Entrar</button>
        </form>
      </div>
    );
  }
  return (
    <div className="app">
      <header className="barra"><span className="marca">Tulip</span><span>Base de vehículos</span></header>
      <main className="msgs" aria-live="polite">
        {!msgs.length && (
          <section className="vacio">
            <h1>¿Qué querés saber de la flota?</h1>
            <div className="sug">{SUGERENCIAS.map((s) => <button key={s} onClick={() => enviar(s)}>{s}</button>)}</div>
          </section>
        )}
        {msgs.map((m, i) => m.role === 'user'
          ? <div key={i} className="m u">{m.text}</div>
          : <div key={i} className="m a">{m.text ? <Markdown texto={m.text} /> : <div className="pensando" role="status" aria-label="Consultando la base" />}</div>)}
        <div ref={fin} />
      </main>
      <div className="entrada">
        <form onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <input type="text" placeholder="Preguntá por un vehículo, un país, una fecha…" aria-label="Pregunta" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} />
          <button className="enviar" disabled={cargando || !texto.trim()} aria-label="Enviar pregunta">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </form>
        <p className="pie">Respuestas generadas con IA a partir de la base cargada. Verificá los datos críticos.</p>
      </div>
    </div>
  );
}
