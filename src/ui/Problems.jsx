import { useState } from 'react';
import Icon from './Icon.jsx';

const NAMES = { error: 'Error', warning: 'Warning', box: 'Layout' };

export default function Problems({ problems, log, failure, onGo, onClose }) {
  const [raw, setRaw] = useState(false);
  return (
    <section className="problems" aria-label="Problems">
      <div className="bar">
        <button className="plain" aria-pressed={!raw} onClick={() => setRaw(false)}>Problems</button>
        <button className="plain" aria-pressed={raw} onClick={() => setRaw(true)} disabled={!log}>Full log</button>
        <span className="spacer" />
        <button className="plain" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </div>
      {raw ? <pre>{log}</pre> : (
        <ul>
          {failure && <li className="error"><div><b>Error</b><span>{failure}</span></div></li>}
          {problems.map((p, i) => (
            <li key={i} className={p.severity}>
              <button disabled={!p.line} onClick={() => onGo(p.file, p.line)}>
                <b>{NAMES[p.severity]}</b><span>{p.message}{p.hint && <em>{p.hint}</em>}</span>{p.line && <small>{p.file}:{p.line}</small>}
              </button>
            </li>
          ))}
          {!failure && !problems.length && <li className="muted">No problems.</li>}
        </ul>
      )}
    </section>
  );
}
