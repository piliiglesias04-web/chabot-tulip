'use client';
import { useState } from 'react';

export default function Admin() {
  const [clave, setClave] = useState('');
  const [ok, setOk] = useState(false);
  const [estado, setEstado] = useState('');
  const [subiendo, setSubiendo] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clave }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.rol === 'admin') setOk(true); else setEstado('Clave de administrador incorrecta');
  }
  async function subir(e) {
    e.preventDefault();
    const f = e.target.archivo.files[0];
    if (!f) return;
    setSubiendo(true); setEstado('Procesando… puede tardar hasta un minuto.');
    const fd = new FormData(); fd.append('archivo', f);
    const r = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    setEstado(r.ok ? `Listo: ${j.filas} vehículos cargados.` : (j.error || 'Error al cargar'));
    setSubiendo(false);
  }
  if (!ok) {
    return (
      <div className="acceso"><form onSubmit={entrar}>
        <h1 className="marca">Administración</h1>
        <input className="campo" type="password" placeholder="Clave de administrador" aria-label="Clave de administrador" value={clave} onChange={(e) => setClave(e.target.value)} autoFocus />
        {estado && <div className="err" role="alert">{estado}</div>}
        <button className="boton">Entrar</button>
      </form></div>
    );
  }
  return (
    <div className="acceso"><form onSubmit={subir}>
      <h1 className="marca">Cargar Excel</h1>
      <p>Reemplaza toda la base por el contenido del archivo.</p>
      <input type="file" name="archivo" accept=".xlsx" aria-label="Archivo Excel" />
      <button className="boton" disabled={subiendo}>{subiendo ? 'Subiendo…' : 'Subir'}</button>
      {estado && <div className={estado.startsWith('Listo') ? 'ok' : 'err'} role="status">{estado}</div>}
    </form></div>
  );
}
