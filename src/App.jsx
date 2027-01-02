import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { openSearchPanel } from '@codemirror/search';
import Editor from './editor/Editor.jsx';
import { useCompile } from './hooks/useCompile.js';
import { useProject } from './hooks/useProject.js';
import { useRender } from './hooks/useRender.js';
import { useSettings } from './hooks/useSettings.js';
import { analyse, countWords, documentOutline } from './project/outline.js';
import { cleanPath, fromBytes, guessMain, isImage, isText, unzip, zip } from './project/files.js';
import { fromLink, toLink } from './project/share.js';
import { removeProject } from './project/store.js';
import { TEMPLATES } from './project/templates.js';
import { packageList } from './tex/compiler.js';
import { english, polish } from './examples.js';
import Dialog from './ui/Dialog.jsx';
import Files from './ui/Files.jsx';
import History from './ui/History.jsx';
import Icon from './ui/Icon.jsx';
import Menu from './ui/Menu.jsx';
import Palette from './ui/Palette.jsx';
import PdfPane from './ui/PdfPane.jsx';
import Problems from './ui/Problems.jsx';
import Projects from './ui/Projects.jsx';
import QuickPane from './ui/QuickPane.jsx';
import { Outline, Symbols } from './ui/Sidebar.jsx';
import TableDialog from './ui/TableDialog.jsx';

const EMPTY = {};
const NO_INDEX = { headings: [], labels: [], cites: [], commands: [], environments: [], todos: [] };
const MAX_FILE = 50e6;
const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
const KEY = MAC ? '⌘' : 'Ctrl+';

function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** What the window begins with: a shared link, the last project, the text of version 2 of this editor, or an example. */
function beginning(settings) {
  const shared = fromLink(location.hash);
  if (location.hash.startsWith('#project=')) window.history.replaceState(null, '', location.pathname + location.search);
  if (shared) return shared;
  const fallback = { name: 'My first document', files: TEMPLATES.find((t) => t.id === 'article').files };
  if (settings.project) return { id: settings.project, fallback };
  try {
    const old = localStorage.getItem('latex-editor:source');
    if (old && old !== english && old !== polish) return { name: 'My document', files: { ...JSON.parse(localStorage.getItem('latex-editor:files') ?? '{}'), 'main.tex': old }, main: 'main.tex' };
  } catch { /* Nothing to bring over. */ }
  return fallback;
}

export default function App() {
  const [settings, setSettings] = useSettings();
  const store = useProject(() => beginning(settings));
  const { project, current } = store;
  const [dialog, setDialog] = useState(null);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [naming, setNaming] = useState(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [target, setTarget] = useState(null);
  const [note, setNote] = useState(null);
  const [packages, setPackages] = useState([]);
  const [pane, setPane] = useState('code');
  const [side, setSide] = useState('files');
  const editor = useRef(null);
  const viewer = useRef(null);

  const files = project?.files ?? EMPTY;
  const wanted = settings.open[project?.id];
  const path = Object.hasOwn(files, wanted) ? wanted : project?.main;
  const data = files[path];
  const text = typeof data === 'string' ? data : null;

  const slow = useDeferredValue(files);
  const index = useMemo(() => (slow === EMPTY ? NO_INDEX : analyse(slow)), [slow]);
  const headings = useMemo(() => (project ? documentOutline(slow, project.main, index) : []), [slow, index, project?.main]);
  const words = useMemo(() => Object.entries(slow).reduce((sum, [name, t]) => sum + (/\.tex$/i.test(name) && typeof t === 'string' ? countWords(t) : 0), 0), [slow]);
  const macros = useMemo(() => index.commands.filter((c) => c.body).map((c) => [`\\${c.name}`, c.body]), [index]);

  const tex = useCompile(project, { auto: settings.auto, onSuccess: () => store.keep() });
  // Until the first PDF is there, the quick preview fills the wait.
  const waiting = settings.view === 'pdf' && !tex.pdf && tex.state === 'running';
  const quick = settings.view === 'quick' || waiting;
  const texts = useMemo(() => (quick && project ? Object.fromEntries(Object.entries(files).filter(([name, t]) => name !== project.main && typeof t === 'string' && /\.tex$/i.test(name))) : EMPTY), [files, quick, project?.main]);
  const render = useRender(quick ? String(files[project?.main] ?? '') : '', texts);

  useEffect(() => { packageList().then(setPackages, () => {}); }, []);
  useEffect(() => { if (project) { document.title = `${project.name} – LaTeX Editor`; if (settings.project !== project.id) setSettings({ project: project.id }); } }, [project?.id, project?.name]);
  useEffect(() => { document.documentElement.dataset.theme = settings.theme; }, [settings.theme]);
  useEffect(() => { document.documentElement.style.setProperty('--editor-size', `${settings.size}px`); }, [settings.size]);
  useEffect(() => { if (!note) return undefined; const timer = setTimeout(() => setNote(null), 7000); return () => clearTimeout(timer); }, [note]);
  useEffect(() => { if (target && editor.current) editor.current.goTo(target.line); }, [target]);
  useEffect(() => {
    const arrived = () => { const shared = fromLink(location.hash); if (shared) { window.history.replaceState(null, '', location.pathname + location.search); store.create(shared); } };
    addEventListener('hashchange', arrived);
    return () => removeEventListener('hashchange', arrived);
  }, []);

  const openFile = useCallback((file) => setSettings((old) => ({ open: { ...old.open, [current.current.id]: file } })), []);
  const go = useCallback((file, line) => {
    if (!Object.hasOwn(current.current.files, file)) return;
    openFile(file);
    setPane('code');
    if (line) setTarget({ line, stamp: Date.now() });
  }, []);

  const showInPdf = useCallback(() => {
    setPane('page');
    setSettings({ view: 'pdf' });
    if (!viewer.current?.toLine(pathNow.current, editor.current.line())) setNote('This line has no place on the page yet.');
  }, []);
  const pathNow = useRef(path);
  pathNow.current = path;

  /** Puts files into the project and returns their paths. */
  const addFiles = useCallback(async (picked, insert, folder = '') => {
    const added = {};
    for (const file of picked) {
      if (file.size > MAX_FILE) { setNote(`${file.name} is larger than 50 MB and was left out.`); continue; }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (/\.zip$/i.test(file.name)) {
        try { for (const [name, content] of Object.entries(unzip(bytes))) added[folder + name] = content; } catch (error) { setNote(`${file.name}: ${error.message}`); }
        continue;
      }
      // Pasted pictures are all called image.png.
      const name = insert && /^image\.png$/.test(file.name) ? `image-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.png` : file.name.replace(/[%#{}~^$&"|<>*?:]/g, '-').replace(/\s+/g, '-');
      const clean = cleanPath((insert && isImage(name) ? 'images/' : folder) + name);
      if (clean) added[clean] = fromBytes(clean, bytes);
    }
    const names = Object.keys(added);
    if (!names.length) return;
    const replaced = names.filter((name) => Object.hasOwn(current.current.files, name));
    if (replaced.length && !confirm(`Replace ${replaced.length === 1 ? replaced[0] : `${replaced.length} files that are already in the project`}?`)) return;
    if (replaced.length) await store.keep('Before replacing files');
    store.files((all) => Object.assign(all, added));
    const pictures = names.filter(isImage);
    if (insert && pictures.length && /\.tex$/i.test(pathNow.current)) {
      // The editor has just been given the new files and is ready after this turn.
      setTimeout(() => editor.current?.insert(pictures.map((name) => `\\begin{figure}[htbp]\n\t\\centering\n\t\\includegraphics[width=\${0.8}\\linewidth]{${name}}\n\t\\caption{\${}}\n\\end{figure}\n`).join('')));
      if (!/\{[^}]*\b(graphicx|tikz|beamer|tikz-cd)\b[^}]*\}/.test(String(current.current.files[current.current.main]))) setNote('Pictures need \\usepackage{graphicx} in the preamble.');
    }
  }, []);

  const importFiles = async (picked) => {
    if (!picked.length) return;
    try {
      const all = {};
      let name = picked[0].name.replace(/\.[^.]+$/, '');
      for (const file of picked) {
        if (file.size > MAX_FILE * 4) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (/\.zip$/i.test(file.name)) { Object.assign(all, unzip(bytes)); continue; }
        const inside = file.webkitRelativePath?.split('/') ?? [];
        if (inside.length > 1) [name] = inside;
        if (inside.some((part) => part.startsWith('.'))) continue;
        const clean = cleanPath(inside.length > 1 ? inside.slice(1).join('/') : file.name);
        if (clean) all[clean] = fromBytes(clean, bytes);
      }
      if (!guessMain(all)) { setNote('There is no .tex file among these.'); return; }
      await store.create({ name, files: all });
      setDialog(null);
    } catch (error) { setNote(`The files could not be read: ${error.message}`); }
  };

  const createFile = (name) => {
    const clean = cleanPath(name);
    if (!clean) { setNote('This name cannot be used.'); return; }
    if (!Object.hasOwn(files, clean)) store.files((all) => { all[clean] = ''; });
    openFile(clean);
  };
  const renameFile = (from, name) => {
    const to = cleanPath(name);
    if (!to || to === from) { if (!to) setNote('This name cannot be used.'); return; }
    if (Object.hasOwn(files, to)) { setNote(`${to} already exists.`); return; }
    const wasMain = project.main === from;
    store.files((all) => { all[to] = all[from]; delete all[from]; });
    if (wasMain) store.change({ main: to });
    if (path === from) openFile(to);
  };
  const removeFile = async (file) => {
    if (Object.keys(files).length === 1) { setNote('A project needs at least one file.'); return; }
    if (!confirm(typeof files[file] === 'string' ? `Delete ${file}? Its text stays in the history.` : `Delete ${file}? This cannot be undone.`)) return;
    await store.keep(`Before deleting ${file}`);
    store.files((all) => { delete all[file]; });
  };
  const restore = async (version, names) => {
    await store.keep('Before restoring');
    store.files((all) => { for (const name of names) { if (Object.hasOwn(version.files, name)) all[name] = version.files[name]; else delete all[name]; } });
    setDialog(null);
    setNote('Restored. What was here before is in the history too.');
  };
  const share = async () => {
    const { link, left } = toLink(project, location.href);
    if (!link) { setNote('The project is too long for a link. Download the .zip and send that.'); return; }
    try { await navigator.clipboard.writeText(link); setNote(`Link copied. It contains the text of the project${left ? `, but not ${left === 1 ? 'one other file' : `${left} other files`}` : ''}. Whoever opens it gets a copy.`); } catch { prompt('Copy this link', link); }
  };

  const title = project?.name.replace(/[\\/:*?"<>|]/g, '-') || 'document';
  const savePdf = () => download(`${title}.pdf`, tex.pdf, 'application/pdf');
  const saveZip = () => download(`${title}.zip`, zip(files), 'application/zip');
  const openPdf = () => { const url = URL.createObjectURL(new Blob([tex.pdf], { type: 'application/pdf' })); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60_000); };
  const compileNow = () => { setSettings({ view: 'pdf' }); tex.run(); };
  const run = useRef(compileNow);
  run.current = compileNow;
  const editorActions = useRef({ compile: () => run.current(), showInPdf, addFiles });
  const picture = useRef(null);

  const actions = [
    { text: 'Compile', keys: `${KEY}Enter`, run: compileNow },
    { text: 'Show the cursor in the PDF', keys: `${KEY}Alt+J`, run: showInPdf },
    { text: 'Insert a table…', run: () => setDialog('table') },
    { text: 'Insert a picture…', run: () => picture.current.click() },
    { text: 'Projects and templates…', run: () => setDialog('projects') },
    { text: 'History…', run: () => setDialog('history') },
    { text: 'Download PDF', run: () => (tex.pdf ? savePdf() : setNote('There is no PDF yet.')) },
    { text: 'Download the project as .zip', run: saveZip },
    { text: 'Copy a link to this project', run: share },
    { text: 'New file…', run: () => { setSettings({ sidebar: true }); setSide('files'); setPane('files'); setNaming({ create: 'new.tex' }); } },
    { text: 'Keyboard shortcuts', run: () => setDialog('keys') },
  ];

  useEffect(() => {
    const keys = (event) => {
      if (!(MAC ? event.metaKey : event.ctrlKey) || event.altKey || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key === 's' && !event.shiftKey) { event.preventDefault(); store.write(); run.current(); }
      if (key === 'enter') { event.preventDefault(); run.current(); }
      if (key === 'k' && !event.shiftKey) { event.preventDefault(); setDialog('palette'); }
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);

  const problems = tex.problems;
  const visible = useMemo(() => (settings.view === 'quick' ? [] : problems), [problems, settings.view]);
  const read = useRef(null);
  read.current = { index, files: Object.keys(files), packages, macros };

  if (!project) return <div className="app"><p className="loading">Opening…</p></div>;

  const count = (kind) => problems.filter((p) => p.severity === kind).length;
  const [errors, warnings] = [count('error') + (tex.failure ? 1 : 0), count('warning')];
  const running = tex.state === 'running';
  const state = running ? tex.progress || 'Compiling…' : tex.failure ?? (tex.state === 'failed' ? `Not compiled.${tex.pdf ? ' The PDF is from the last run that worked.' : ''}` : tex.state === 'done' ? `Compiled in ${(tex.time / 1000).toFixed(1)} s with ${tex.engine === 'xelatex' ? 'XeLaTeX' : 'pdfLaTeX'}` : '');
  const split = settings.split;
  const resize = (value) => setSettings({ split: Math.min(80, Math.max(20, value)) });
  const drag = (event) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const [left, right] = [event.currentTarget.previousElementSibling.getBoundingClientRect().left, event.currentTarget.nextElementSibling.getBoundingClientRect().right];
    resize(((event.clientX - left) / (right - left)) * 100);
  };
  const tool = (icon, label, act) => <button className="plain" title={label} aria-label={label} onMouseDown={(event) => event.preventDefault()} onClick={act}><Icon name={icon} /></button>;

  return (
    <div className="app" data-pane={pane} data-sidebar={settings.sidebar || undefined}>
      <header>
        <button className="plain wide-only" title="Files and outline" aria-label="Files and outline" aria-pressed={settings.sidebar} onClick={() => setSettings({ sidebar: !settings.sidebar })}><Icon name="menu" /></button>
        <button onClick={() => setDialog('projects')}>Projects</button>
        <input className="project-name" aria-label="Name of the project" value={project.name} spellCheck="false" onChange={(event) => store.change({ name: event.target.value })} />
        <span className="spacer" />
        {running ? <button className="primary" onClick={tex.stop} title="Stop the compilation"><Icon name="stop" />Stop</button> : <button className="primary" onClick={compileNow} title={`${KEY}Enter`}><Icon name="play" />Compile</button>}
        <button className="plain" title={`Go to a file, heading, action or text (${KEY}K)`} aria-label="Go to" onClick={() => setDialog('palette')}><Icon name="search" /></button>
        <button className="plain wide-only" title="History" aria-label="History" onClick={() => setDialog('history')}><Icon name="history" /></button>
        <button className="plain wide-only" title="Copy a link to this project" aria-label="Copy a link" onClick={share}><Icon name="share" /></button>
        <Menu icon="download" label="Download">
          <button disabled={!tex.pdf} onClick={savePdf}>PDF</button>
          <button onClick={saveZip}>Project (.zip)</button>
          {text !== null && <button onClick={() => download(path.split('/').at(-1), text, 'text/plain')}>{path.split('/').at(-1)}</button>}
          <button disabled={!tex.pdf} onClick={openPdf}>Open the PDF in a tab</button>
          {settings.view === 'quick' && <button onClick={() => window.print()}>Print the quick preview</button>}
        </Menu>
        <Menu icon="settings" label="Settings">
          <label>Compiler <select value={project.engine} onChange={(event) => store.change({ engine: event.target.value })}><option value="auto">Automatic</option><option value="pdflatex">pdfLaTeX</option><option value="xelatex">XeLaTeX</option></select></label>
          <label><input type="checkbox" checked={settings.auto} onChange={(event) => setSettings({ auto: event.target.checked })} /> Compile while typing</label>
          <label><input type="checkbox" checked={settings.spellcheck} onChange={(event) => setSettings({ spellcheck: event.target.checked })} /> Check spelling (by the browser)</label>
          <label>Theme <select value={settings.theme} onChange={(event) => setSettings({ theme: event.target.value })}><option value="system">As the system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
          <label>Text size <input type="number" min="10" max="28" value={settings.size} onChange={(event) => setSettings({ size: Math.min(28, Math.max(10, Number(event.target.value) || 14)) })} /></label>
          <button onClick={() => setDialog('history')}>History…</button>
          <button onClick={share}>Copy a link to this project</button>
          <button onClick={() => setDialog('keys')}>Keyboard shortcuts</button>
        </Menu>
      </header>

      {store.elsewhere && <p className="banner" role="alert">This project is open in another tab. Edit it in one of them only, or the last one to save wins.</p>}

      <main style={{ '--left': `${split}fr`, '--right': `${100 - split}fr` }}>
        <aside>
          <nav className="tabs">
            <button className="plain" aria-pressed={side === 'files'} onClick={() => setSide('files')}><Icon name="files" />Project</button>
            <button className="plain" aria-pressed={side === 'symbols'} onClick={() => setSide('symbols')}><Icon name="symbols" />Symbols</button>
          </nav>
          {side === 'symbols' ? <Symbols onPick={(symbol) => { editor.current?.write(symbol); setPane('code'); }} /> : (
            <>
              <Files
                files={files} main={project.main} open={path} naming={naming} setNaming={setNaming} onOpen={(file) => go(file)} onCreate={createFile} onRename={renameFile} onRemove={removeFile}
                onMain={(file) => store.change({ main: file })} onUpload={(picked, folder) => addFiles(picked, false, folder)}
                onDownload={(file) => download(file.split('/').at(-1), files[file], isText(file) ? 'text/plain' : 'application/octet-stream')}
              />
              <Outline headings={headings} todos={index.todos} here={{ file: path, line: cursor.line }} onGo={go} />
            </>
          )}
        </aside>
        <section className="source" aria-label="Source">
          {text !== null ? (
            <>
              <div className="toolbar" role="toolbar" aria-label="Insert">
                <button className="plain" title={`Bold (${KEY}B)`} aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.current.wrap('\\textbf{', '}')}><b>B</b></button>
                <button className="plain" title={`Italic (${KEY}I)`} aria-label="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.current.wrap('\\textit{', '}')}><i>I</i></button>
                {tool('math', 'Formula', () => editor.current.wrap('$', '$'))}
                {tool('heading', 'Heading', () => editor.current.insert('\\section{${}}\n'))}
                {tool('list', 'List', () => editor.current.insert('\\begin{itemize}\n\t\\item ${}\n\\end{itemize}\n'))}
                {tool('link', 'Link', () => editor.current.insert('\\href{${https://}}{${text}}'))}
                {tool('image', 'Picture', () => picture.current.click())}
                {tool('table', 'Table', () => setDialog('table'))}
                <span className="path">{path}</span>
                {tool('search', `Find and replace (${KEY}F)`, () => editor.current.run(openSearchPanel))}
                {tool('locate', `Show this place in the PDF (${KEY}Alt+J)`, showInPdf)}
              </div>
              <Editor ref={editor} project={project.id} path={path} revision={store.revision} text={text} problems={visible} spellcheck={settings.spellcheck} onChange={store.edit} onCursor={setCursor} read={() => read.current} actions={editorActions.current} />
            </>
          ) : <Binary key={path} path={path} data={data} />}
          <input ref={picture} type="file" accept="image/png,image/jpeg,application/pdf" multiple hidden onChange={(event) => { addFiles([...event.target.files], true); event.target.value = ''; }} />
        </section>
        <div
          className="divider" role="separator" aria-orientation="vertical" aria-label="Resize panels" aria-valuenow={Math.round(split)} aria-valuemin={20} aria-valuemax={80} tabIndex={0}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={drag} onDoubleClick={() => resize(50)}
          onKeyDown={(event) => { const step = { ArrowLeft: -2, ArrowRight: 2 }[event.key]; if (step) resize(split + step); }}
        />
        <section className="output" aria-label="Preview">
          <nav className="tabs">
            <button className="plain" aria-pressed={settings.view === 'pdf'} onClick={() => setSettings({ view: 'pdf' })}>PDF</button>
            <button className="plain" aria-pressed={settings.view === 'quick'} onClick={() => setSettings({ view: 'quick' })} title="An approximation drawn at once, without TeX">Quick preview</button>
            <span className={`state ${running ? 'running' : tex.state === 'failed' && settings.view === 'pdf' ? 'error' : ''}`} role="status">{settings.view === 'pdf' ? state : render.failure ?? ''}</span>
          </nav>
          {settings.view === 'pdf' ? (
            <PdfPane key={project.id} ref={viewer} project={project.id} pdf={tex.pdf} pages={tex.pages} onSource={go}>
              {waiting ? <><p className="banner">{state} Until the PDF is ready, this is the quick preview.</p><QuickPane html={render.html} onJump={(line) => go(project.main, line)} /></> : (
                <div className="nothing">
                  {errors > 0 ? <><p>TeX stopped at an error, so there is no PDF.</p><button onClick={() => setProblemsOpen(true)}>Show the problems</button></> : <p>Press Compile to make the PDF.</p>}
                </div>
              )}
            </PdfPane>
          ) : <QuickPane html={render.html} onJump={(line) => go(project.main, line)} />}
        </section>
      </main>

      {problemsOpen && <Problems problems={problems} log={tex.log} failure={tex.failure} onGo={go} onClose={() => setProblemsOpen(false)} />}
      {note && <p className="note" role="status">{note}<button className="plain" onClick={() => setNote(null)} aria-label="Close"><Icon name="close" /></button></p>}

      <footer>
        <button className={`chip ${errors ? 'error' : warnings ? 'warning' : ''}`} aria-expanded={problemsOpen} onClick={() => setProblemsOpen(!problemsOpen)}>
          {errors ? `${errors} ${errors === 1 ? 'error' : 'errors'}` : warnings ? `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}` : 'No problems'}
        </button>
        <span>Line {cursor.line}, column {cursor.column}</span>
        <span title="Words of running text in all .tex files, without commands and formulas">{words.toLocaleString('en')} words</span>
        <span className="spacer" />
        <span className={store.saved === 'failed' ? 'error' : ''}>{{ saved: 'Saved in this browser', saving: 'Saving…', failed: 'Not saved: this browser refuses. Download the project.' }[store.saved]}</span>
        <a href="https://github.com/dxavvv/latex-editor" target="_blank" rel="noopener noreferrer">Source</a>
      </footer>
      <nav className="panes" aria-label="Panels">
        {[['files', 'files', 'Project'], ['code', 'file', 'Source'], ['page', 'book', 'Page']].map(([id, icon, label]) => <button key={id} className="plain" aria-pressed={pane === id} onClick={() => setPane(id)}><Icon name={icon} />{label}</button>)}
      </nav>

      {dialog === 'projects' && (
        <Projects
          current={project.id} onClose={() => setDialog(null)} onImport={importFiles} onOpen={(id) => { store.open(id); setDialog(null); }}
          onCreate={(template) => { store.create({ name: template.name, files: { ...template.files }, main: 'main.tex' }); setDialog(null); }}
          onRemoved={() => { const { id } = project; store.create({ name: 'Untitled', files: { ...TEMPLATES[0].files } }).then(() => removeProject(id)); setDialog(null); }}
        />
      )}
      {dialog === 'history' && <History project={project} onKeep={store.keep} onRestore={restore} onClose={() => setDialog(null)} />}
      {dialog === 'palette' && <Palette files={files} headings={headings} actions={actions} onGo={go} onClose={() => setDialog(null)} />}
      {dialog === 'table' && <TableDialog booktabs={/\{[^}]*\bbooktabs\b[^}]*\}/.test(String(files[project.main]))} onInsert={(source) => setTimeout(() => editor.current?.write(source))} onClose={() => setDialog(null)} />}
      {dialog === 'keys' && (
        <Dialog title="Keyboard shortcuts" onClose={() => setDialog(null)}>
          <dl className="keys">
            {[['Enter', 'Compile'], ['S', 'Save and compile'], ['K', 'Go to a file, heading, action or text'], ['F', 'Find and replace in this file'], ['B', 'Bold'], ['I', 'Italic'], ['Shift+M', 'Formula'], ['/', 'Turn lines into comments and back'], ['Alt+J', 'Show this place in the PDF'], ['D', 'Select the next occurrence too'], ['Space', 'Suggestions'], ['Z', 'Undo']].map(([key, what]) => <div key={key}><dt><kbd>{KEY}{key}</kbd></dt><dd>{what}</dd></div>)}
            <div><dt>Double click</dt><dd>On the page: go to its source</dd></div>
            <div><dt>{KEY}wheel</dt><dd>On the page: zoom</dd></div>
          </dl>
        </Dialog>
      )}
    </div>
  );
}

function Binary({ path, data }) {
  const url = useMemo(() => (/\.(png|jpe?g)$/i.test(path) ? URL.createObjectURL(new Blob([data])) : null), [path, data]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (/\.pdf$/i.test(path)) return <PdfPane pdf={data} pages={null} project={path} onSource={() => {}} />;
  return <div className="nothing">{url ? <img src={url} alt={path} /> : <p>{path} cannot be shown here. TeX can still use it.</p>}<p className="muted">{(data.length / 1024).toFixed(0)} KB</p></div>;
}
