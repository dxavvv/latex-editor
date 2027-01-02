import { useEffect, useState } from 'react';
import { TEMPLATES } from '../project/templates.js';
import { listProjects, loadProject, newId, removeProject, saveProject } from '../project/store.js';
import Dialog from './Dialog.jsx';

export default function Projects({ current, onOpen, onCreate, onImport, onRemoved, onClose }) {
  const [list, setList] = useState([]);
  const load = () => listProjects().then(setList, () => {});
  useEffect(() => { load(); }, []);
  const copy = async (id) => { const project = await loadProject(id); await saveProject({ ...project, id: newId(), name: `${project.name} (copy)`, updated: Date.now() }); load(); };
  const remove = async (project) => {
    if (!confirm(`Delete the project “${project.name}” with all its files and its history? This cannot be undone.`)) return;
    await removeProject(project.id);
    if (project.id === current) onRemoved();
    load();
  };
  return (
    <Dialog title="Projects" onClose={onClose} wide>
      <div className="bar">
        <label className="button">Open a .zip<input type="file" accept=".zip" onChange={(event) => { onImport([...event.target.files]); event.target.value = ''; }} /></label>
        <label className="button">Open files<input type="file" multiple onChange={(event) => { onImport([...event.target.files]); event.target.value = ''; }} /></label>
        <label className="button">Open a folder<input type="file" webkitdirectory="" onChange={(event) => { onImport([...event.target.files]); event.target.value = ''; }} /></label>
        <span className="muted">From Overleaf: Menu, Download, Source.</span>
      </div>
      <h3>New</h3>
      <div className="templates">
        {TEMPLATES.map((t) => <button key={t.id} onClick={() => onCreate(t)}><b>{t.name}</b><small>{t.about}</small></button>)}
      </div>
      <h3>Yours</h3>
      <ul className="projects">
        {list.map((project) => (
          <li key={project.id}>
            <button className="plain" onClick={() => onOpen(project.id)} aria-current={project.id === current || undefined}><b>{project.name}</b><small>{new Date(project.updated).toLocaleString()} · {project.count} {project.count === 1 ? 'file' : 'files'}</small></button>
            <button className="plain" onClick={() => copy(project.id)}>Copy</button>
            <button className="plain danger" onClick={() => remove(project)}>Delete</button>
          </li>
        ))}
      </ul>
      <p className="muted">Projects are kept in this browser only. Clearing its data deletes them, so download a .zip of anything that matters.</p>
    </Dialog>
  );
}
