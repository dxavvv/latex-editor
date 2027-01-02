import { useMemo } from 'react';
import katex from 'katex';
import { SYMBOLS } from '../editor/commands.js';

export function Outline({ headings, todos, here, onGo }) {
  const top = Math.min(...headings.map((h) => h.level));
  // The heading above the cursor.
  const active = headings.findLast((h) => h.file === here.file && h.line <= here.line);
  return (
    <div className="outline">
      <div className="section"><h2>Outline</h2></div>
      {headings.length === 0 && <p className="muted">Headings appear here.</p>}
      <ul>
        {headings.map((h, i) => <li key={i}><button className="entry" aria-current={h === active || undefined} style={{ '--depth': h.level - top }} onClick={() => onGo(h.file, h.line)}>{h.title}</button></li>)}
      </ul>
      {todos.length > 0 && <div className="section"><h2>To do</h2></div>}
      <ul>{todos.map((t, i) => <li key={i}><button className="entry todo" title={`${t.file}, line ${t.line}`} onClick={() => onGo(t.file, t.line)}>{t.text}</button></li>)}</ul>
    </div>
  );
}

export function Symbols({ onPick }) {
  const groups = useMemo(() => SYMBOLS.map(([name, list]) => [name, list.map((tex) => [tex, katex.renderToString(tex, { throwOnError: false, output: 'html' })])]), []);
  return (
    <div className="symbols">
      {groups.map(([name, list]) => (
        <section key={name}>
          <div className="section"><h2>{name}</h2></div>
          <div className="grid">{list.map(([tex, html]) => <button key={tex} title={tex} aria-label={tex} onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(tex)} dangerouslySetInnerHTML={{ __html: html }} />)}</div>
        </section>
      ))}
    </div>
  );
}
