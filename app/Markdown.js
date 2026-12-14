// Renderizador mínimo y seguro (sin HTML crudo): párrafos, **negrita**, listas y tablas.
function inline(t, k) {
  return t.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={`${k}-${i}`}>{p.slice(2, -2)}</strong> : p);
}
const celdas = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export default function Markdown({ texto }) {
  const lineas = texto.split('\n');
  const out = [];
  let i = 0;
  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) { i++; continue; }
    if (l.trim().startsWith('|')) {
      const bloque = [];
      while (i < lineas.length && lineas[i].trim().startsWith('|')) bloque.push(lineas[i++]);
      const filas = bloque.filter((x) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(x) || !x.includes('-')).map(celdas);
      const [cab, ...cuerpo] = filas;
      out.push(
        <div className="tabla" key={out.length}><table>
          <thead><tr>{cab.map((c, j) => <th key={j}>{inline(c, j)}</th>)}</tr></thead>
          <tbody>{cuerpo.map((f, r) => <tr key={r}>{f.map((c, j) => <td key={j}>{inline(c, j)}</td>)}</tr>)}</tbody>
        </table></div>);
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s+/.test(l)) {
      const ord = /^\s*\d+\./.test(l);
      const items = [];
      while (i < lineas.length && /^\s*([-*•]|\d+\.)\s+/.test(lineas[i])) items.push(lineas[i++].replace(/^\s*([-*•]|\d+\.)\s+/, ''));
      const Tag = ord ? 'ol' : 'ul';
      out.push(<Tag key={out.length}>{items.map((it, j) => <li key={j}>{inline(it, j)}</li>)}</Tag>);
      continue;
    }
    const par = [];
    while (i < lineas.length && lineas[i].trim() && !lineas[i].trim().startsWith('|') && !/^\s*([-*•]|\d+\.)\s+/.test(lineas[i])) par.push(lineas[i++]);
    out.push(<p key={out.length}>{inline(par.join(' '), out.length)}</p>);
  }
  return <>{out}</>;
}
