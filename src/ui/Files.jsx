import { useState } from 'react';
import { isImage, tree } from '../project/files.js';
import Icon from './Icon.jsx';

const iconOf = (path) => (isImage(path) ? 'image' : /\.bib$/i.test(path) ? 'book' : 'file');

function Name({ value, onDone }) {
  const finish = (event) => onDone(event.target.value.trim());
  const keys = (event) => {
    if (event.key === 'Enter') finish(event);
    if (event.key === 'Escape') onDone(null);
  };
  const ready = (input) => { if (input && document.activeElement !== input) { input.focus(); const dot = value.lastIndexOf('.'); input.setSelectionRange(value.lastIndexOf('/') + 1, dot > 0 ? dot : value.length); } };
  return <input className="name" ref={ready} defaultValue={value} aria-label="Name of the file, with its folder" spellCheck="false" onBlur={finish} onKeyDown={keys} />;
}

export default function Files({ files, main, open, naming, setNaming, onOpen, onCreate, onRename, onRemove, onMain, onUpload, onDownload }) {
  const [closed, setClosed] = useState(() => new Set());
  const [menu, setMenu] = useState(null);
  const [over, setOver] = useState(null);
  const toggle = (path) => setClosed((old) => { const next = new Set(old); if (!next.delete(path)) next.add(path); return next; });

  const drop = (event, folder) => {
    event.preventDefault();
    event.stopPropagation();
    setOver(null);
    const moved = event.dataTransfer.getData('application/x-project-file');
    if (moved) onRename(moved, folder + moved.split('/').at(-1));
    else onUpload([...event.dataTransfer.files], folder);
  };
  const target = (folder) => ({ onDragOver: (event) => { event.preventDefault(); event.stopPropagation(); setOver(folder); }, onDragLeave: () => setOver(null), onDrop: (event) => drop(event, folder) });

  const rows = (nodes, depth) => nodes.map((node) => {
    const style = { '--depth': depth };
    if (node.children) {
      const shut = closed.has(node.path);
      return (
        <li key={`${node.path}/`}>
          <div className={`row ${over === `${node.path}/` ? 'over' : ''}`} style={style} {...target(`${node.path}/`)}>
            <button className="entry" aria-expanded={!shut} onClick={() => toggle(node.path)}><Icon name="folder" />{node.name}</button>
            <button className="tool" title="New file in this folder" aria-label={`New file in ${node.name}`} onClick={() => setNaming({ create: `${node.path}/new.tex` })}><Icon name="plus" /></button>
          </div>
          {!shut && <ul>{rows(node.children, depth + 1)}</ul>}
        </li>
      );
    }
    if (naming?.rename === node.path) return <li key={node.path}><div className="row" style={style}><Name value={node.path} onDone={(name) => { setNaming(null); if (name && name !== node.path) onRename(node.path, name); }} /></div></li>;
    return (
      <li key={node.path}>
        <div className={`row ${open === node.path ? 'open' : ''}`} style={style}>
          <button
            className="entry" title={node.path} draggable onDragStart={(event) => event.dataTransfer.setData('application/x-project-file', node.path)}
            onClick={() => onOpen(node.path)} onDoubleClick={() => setNaming({ rename: node.path })} aria-current={open === node.path || undefined}
            onKeyDown={(event) => { if (event.key === 'F2') setNaming({ rename: node.path }); if (event.key === 'Delete') onRemove(node.path); }}
          >
            <Icon name={iconOf(node.path)} /><span>{node.name}</span>{main === node.path && <small title="This file is compiled">main</small>}
          </button>
          <button className="tool" aria-label={`Actions for ${node.name}`} aria-expanded={menu === node.path} onClick={() => setMenu(menu === node.path ? null : node.path)}><Icon name="more" /></button>
        </div>
        {menu === node.path && (
          <div className="inline-menu" onClick={() => setMenu(null)}>
            <button onClick={() => setNaming({ rename: node.path })}>Rename or move</button>
            {/\.(tex|ltx)$/i.test(node.path) && main !== node.path && <button onClick={() => onMain(node.path)}>Compile this file</button>}
            <button onClick={() => onDownload(node.path)}>Download</button>
            <button className="danger" onClick={() => onRemove(node.path)}>Delete</button>
          </div>
        )}
      </li>
    );
  });

  return (
    <div className={`files ${over === '' ? 'over' : ''}`} {...target('')}>
      <div className="section">
        <h2>Files</h2>
        <button className="tool" title="New file" aria-label="New file" onClick={() => setNaming({ create: 'new.tex' })}><Icon name="plus" /></button>
        <label className="tool" title="Add files from this computer"><Icon name="upload" /><input type="file" multiple aria-label="Add files" onChange={(event) => { onUpload([...event.target.files], ''); event.target.value = ''; }} /></label>
      </div>
      <ul>
        {naming?.create && <li><div className="row"><Name value={naming.create} onDone={(name) => { setNaming(null); if (name) onCreate(name); }} /></div></li>}
        {rows(tree(Object.keys(files)), 0)}
      </ul>
    </div>
  );
}
