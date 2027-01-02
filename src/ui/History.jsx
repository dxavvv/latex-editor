import { useEffect, useMemo, useRef, useState } from 'react';
import { unifiedMergeView } from '@codemirror/merge';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { listVersions } from '../project/store.js';
import Dialog from './Dialog.jsx';

function Changes({ before, now }) {
  const host = useRef(null);
  useEffect(() => {
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({ doc: now, extensions: [lineNumbers(), EditorView.lineWrapping, EditorState.readOnly.of(true), EditorView.editable.of(false), unifiedMergeView({ original: before, mergeControls: false, collapseUnchanged: { margin: 2, minSize: 5 } })] }),
    });
    return () => view.destroy();
  }, [before, now]);
  return <div className="changes" ref={host} />;
}

export default function History({ project, onKeep, onRestore, onClose }) {
  const [versions, setVersions] = useState(null);
  const [picked, setPicked] = useState(0);
  const [file, setFile] = useState(null);
  const load = () => listVersions(project.id).then(setVersions, () => setVersions([]));
  useEffect(() => { load(); }, []);
  const version = versions?.[picked];
  const changed = useMemo(() => {
    if (!version) return [];
    const names = new Set([...Object.keys(version.files), ...Object.keys(project.files).filter((f) => typeof project.files[f] === 'string')]);
    return [...names].filter((name) => version.files[name] !== project.files[name]).sort();
  }, [version, project]);
  const shown = changed.includes(file) ? file : changed[0];
  const keep = async () => { const label = prompt('Name of this version', ''); if (label?.trim()) { await onKeep(label.trim()); await load(); setPicked(0); } };
  return (
    <Dialog title="History" onClose={onClose} wide>
      <div className="history">
        <div>
          <button onClick={keep}>Name the current version…</button>
          <ol>
            {versions?.map((v, i) => (
              <li key={v.id}><button className="plain" aria-current={i === picked || undefined} onClick={() => setPicked(i)}><b>{v.label || 'Automatic'}</b><small>{new Date(v.time).toLocaleString()}</small></button></li>
            ))}
          </ol>
          {versions?.length === 0 && <p className="muted">No versions yet. One is kept after a successful compilation, at most every five minutes.</p>}
        </div>
        {version && (
          <div>
            <div className="bar">
              {changed.length > 1 ? <select aria-label="Changed file" value={shown} onChange={(event) => setFile(event.target.value)}>{changed.map((name) => <option key={name}>{name}</option>)}</select> : <span>{shown ?? 'Nothing has changed since this version.'}</span>}
              <span className="spacer" />
              {changed.length > 0 && <button onClick={() => onRestore(version, [shown])}>Restore this file</button>}
              {changed.length > 1 && <button onClick={() => onRestore(version, changed)}>Restore all text</button>}
            </div>
            {shown && <Changes before={version.files[shown] ?? ''} now={project.files[shown] ?? ''} />}
            {shown && <p className="muted">Green was added since that version, red was removed.</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
