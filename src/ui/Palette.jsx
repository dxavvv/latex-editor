import { useMemo, useState } from 'react';
import Dialog from './Dialog.jsx';

const LIMIT = 60;

/** Finds files, headings, actions and, from three letters on, text in all files. */
export default function Palette({ files, headings, actions, onGo, onClose }) {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const list = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (text) => words.every((word) => text.toLowerCase().includes(word));
    const out = [
      ...Object.keys(files).filter(fits).map((file) => ({ kind: 'File', text: file, run: () => onGo(file) })),
      ...actions.filter((a) => fits(a.text)).map((a) => ({ kind: a.keys ?? 'Action', text: a.text, run: a.run })),
      ...headings.filter((h) => fits(h.title)).map((h) => ({ kind: 'Heading', text: h.title, run: () => onGo(h.file, h.line) })),
    ];
    const exact = query.trim().toLowerCase();
    if (exact.length >= 3) {
      for (const [file, text] of Object.entries(files)) {
        if (typeof text !== 'string' || out.length > LIMIT) continue;
        text.split('\n').forEach((line, i) => { if (out.length <= LIMIT && line.toLowerCase().includes(exact)) out.push({ kind: `${file}:${i + 1}`, text: line.trim(), run: () => onGo(file, i + 1) }); });
      }
    }
    return out.slice(0, LIMIT);
  }, [query, files, headings, actions]);
  const pick = (item) => { if (item) { onClose(); setTimeout(item.run); } };
  const keys = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) { event.preventDefault(); setAt((old) => (old + step + list.length) % Math.max(1, list.length)); }
    if (event.key === 'Enter') { event.preventDefault(); pick(list[at]); }
  };
  return (
    <Dialog title="Go to" onClose={onClose}>
      <input className="query" type="search" placeholder="A file, a heading, an action or any text" aria-label="Search the project" value={query} onChange={(event) => { setQuery(event.target.value); setAt(0); }} onKeyDown={keys} />
      <ul className="results" role="listbox" aria-label="Results">
        {list.map((item, i) => (
          <li key={`${item.kind}${i}`} role="option" aria-selected={i === at} ref={i === at ? (row) => row?.scrollIntoView({ block: 'nearest' }) : null} onClick={() => pick(item)}><span>{item.text}</span><small>{item.kind}</small></li>
        ))}
      </ul>
      {!list.length && <p className="muted">Nothing found.</p>}
    </Dialog>
  );
}
