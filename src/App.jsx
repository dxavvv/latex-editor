import { useCallback, useEffect, useRef, useState } from 'react';
import Editor from './components/Editor.jsx';
import Preview from './components/Preview.jsx';
import { useRender } from './hooks/useRender.js';
import { english, polish } from './examples.js';

const STORAGE_KEY = 'latex-editor:source';
const FILES_KEY = 'latex-editor:files';
const EXAMPLES = { en: english, pl: polish };

function stored(key, fallback, parse = (value) => value) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : parse(value);
  } catch { return fallback; }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [source, setSource] = useState(() => stored(STORAGE_KEY, english));
  const [files, setFiles] = useState(() => stored(FILES_KEY, {}, JSON.parse));
  const [name, setName] = useState('document.tex');
  const [split, setSplit] = useState(50);
  const [listOpen, setListOpen] = useState(false);
  const [saved, setSaved] = useState(true);
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const editor = useRef(null);
  const { html, warnings, failure, busy } = useRender(source, files);

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, source);
        localStorage.setItem(FILES_KEY, JSON.stringify(files));
        setSaved(true);
      } catch { setSaved(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [source, files]);

  const save = useCallback(() => download(name, source, 'text/x-tex'), [name, source]);

  useEffect(() => {
    const keys = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [save]);

  // With several files, the one with \documentclass is the document; the rest serve \input.
  const open = async (event) => {
    const picked = await Promise.all([...event.target.files].map(async (file) => [file.name, await file.text()]));
    event.target.value = '';
    if (!picked.length) return;
    const main = picked.find(([, text]) => /^[^%\n]*\\documentclass/m.test(text)) ?? (picked.length === 1 && /\\(input|include)\b/.test(source) ? null : picked[0]);
    const others = Object.fromEntries(picked.filter((file) => file !== main));
    if (main) {
      setName(main[0]);
      setSource(main[1]);
      setFiles(others);
    } else setFiles((old) => ({ ...old, ...others }));
  };

  const example = (event) => {
    const text = EXAMPLES[event.target.value];
    event.target.value = '';
    if (text && confirm('Replace the current text with the example?')) {
      setSource(text);
      setFiles({});
      setName('document.tex');
    }
  };

  const detach = (file) => setFiles(({ [file]: _, ...rest }) => rest);
  const jump = (line) => editor.current.goToLine(line);

  const drag = (event) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.parentElement.getBoundingClientRect();
    setSplit(Math.min(80, Math.max(20, ((event.clientX - box.left) / box.width) * 100)));
  };

  const nudge = (event) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[event.key];
    if (step) setSplit((value) => Math.min(80, Math.max(20, value + step)));
  };

  const count = warnings.length;
  const status = failure ?? (busy ? 'Rendering…' : saved ? 'Saved in this browser.' : 'This browser does not allow saving. Use Save .tex.');

  return (
    <div className="app">
      <header>
        <h1>LaTeX Editor</h1>
        <div className="actions">
          <label className="button" title="Choose several files at once to use \input">
            Open<input type="file" accept=".tex,.txt" multiple onChange={open} />
          </label>
          <button onClick={save} title="Ctrl+S">Save .tex</button>
          <select className="button" aria-label="Load an example" defaultValue="" onChange={example}>
            <option value="" disabled>Examples</option>
            <option value="en">English</option>
            <option value="pl">Po polsku</option>
          </select>
          <button className="primary" disabled={!html} onClick={() => window.print()} title="Choose “Save as PDF” in the print dialog">
            Print / PDF
          </button>
        </div>
      </header>
      <main style={{ '--split': `${split}%` }}>
        <Editor ref={editor} code={source} onChange={setSource} dark={dark} />
        <div
          className="divider" role="separator" aria-orientation="vertical" aria-label="Resize panels"
          aria-valuenow={Math.round(split)} aria-valuemin={20} aria-valuemax={80} tabIndex={0}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={drag} onKeyDown={nudge}
        />
        <Preview html={html} onJump={jump} />
      </main>
      {listOpen && count > 0 && (
        <ul className="problems">
          {warnings.map((warning) => (
            <li key={warning.message}>
              {warning.line
                ? <button onClick={() => jump(warning.line)}><b>Line {warning.line}</b> {warning.message}</button>
                : <span>{warning.message}</span>}
            </li>
          ))}
        </ul>
      )}
      <footer>
        <span role="status" className={failure ? 'error' : ''}>{status}</span>
        {Object.keys(files).map((file) => (
          <button key={file} className="chip" onClick={() => detach(file)} title="Remove this file">{file} ×</button>
        ))}
        <span className="spacer" />
        {count > 0 && (
          <button className="chip warning" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            {count} {count === 1 ? 'warning' : 'warnings'}
          </button>
        )}
        <a href="https://github.com/dxavvv/latex-editor" target="_blank" rel="noopener noreferrer">Source</a>
      </footer>
    </div>
  );
}
