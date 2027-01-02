import { useCallback, useEffect, useRef, useState } from 'react';
import { guessMain, isTex } from '../project/files.js';
import { addVersion, listProjects, loadProject, newId, saveProject } from '../project/store.js';

const SAVE_DELAY = 400;
const VERSION_INTERVAL = 5 * 60_000;

/** The open project, saved shortly after every change. `revision` grows when files change behind the editor's back. */
export function useProject(first) {
  const [project, setProject] = useState(null);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState('saved');
  const [elsewhere, setElsewhere] = useState(false);
  const current = useRef(null);
  const timer = useRef(0);
  const version = useRef({ time: 0, files: null });
  const unlock = useRef(() => {});

  const write = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = 0;
    if (!current.current) return;
    try { await saveProject(current.current); if (!timer.current) setSaved('saved'); } catch { setSaved('failed'); }
  }, []);

  const put = useCallback((next, { outside = false } = {}) => {
    current.current = { ...next, updated: Date.now() };
    setProject(current.current);
    if (outside) setRevision((n) => n + 1);
    setSaved('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(write, SAVE_DELAY);
  }, [write]);

  const show = useCallback(async (next) => {
    if (timer.current) await write();
    current.current = next;
    version.current = { time: Date.now(), files: next.files };
    setProject(next);
    setRevision((n) => n + 1);
    unlock.current();
    setElsewhere(false);
    // Two tabs with the same project would overwrite each other.
    navigator.locks?.request(`latex-editor:${next.id}`, { ifAvailable: true }, (lock) => {
      if (!lock) { if (current.current?.id === next.id) setElsewhere(true); return undefined; }
      return new Promise((resolve) => { unlock.current = resolve; });
    });
  }, [write]);

  const create = useCallback(async ({ name, files, main, engine = 'auto' }) => {
    const next = { id: newId(), name, files, main: main ?? guessMain(files) ?? Object.keys(files)[0], engine, updated: Date.now() };
    await show(next);
    try { await saveProject(next); setSaved('saved'); } catch { setSaved('failed'); }
    return next;
  }, [show]);

  const open = useCallback(async (id) => {
    const next = await loadProject(id);
    if (next) await show(next);
    return next;
  }, [show]);

  /** Keeps a version, at most one in five minutes unless it has a label. */
  const keep = useCallback(async (label = '') => {
    const now = current.current;
    if (!now || (!label && (now.files === version.current.files || Date.now() - version.current.time < VERSION_INTERVAL))) return;
    version.current = { time: Date.now(), files: now.files };
    await addVersion(now, label).catch(() => setSaved('failed'));
  }, []);

  const edit = useCallback((path, data) => put({ ...current.current, files: { ...current.current.files, [path]: data } }), [put]);
  const change = useCallback((fields) => put({ ...current.current, ...fields }), [put]);

  /** Replaces the set of files; `update` gets a copy it may change. */
  const files = useCallback((update) => {
    const all = { ...current.current.files };
    update(all);
    let { main } = current.current;
    if (!Object.hasOwn(all, main)) main = guessMain(all) ?? Object.keys(all).find(isTex) ?? Object.keys(all)[0] ?? 'main.tex';
    put({ ...current.current, files: all, main }, { outside: true });
  }, [put]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const start = await first();
      try {
        if (!start.id) { await create(start); return; }
        if (await open(start.id)) return;
        const [latest] = await listProjects();
        if (!latest || !(await open(latest.id))) await create(start.fallback);
      } catch {
        // No storage, as in some private windows. Work goes on, and the status line says that nothing is saved.
        const { name, files } = start.fallback ?? start;
        await show({ id: newId(), name, files, main: guessMain(files), engine: 'auto', updated: Date.now() });
        setSaved('failed');
      }
    })();
  }, []);

  useEffect(() => {
    const leave = () => { if (timer.current) write(); };
    const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
    addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => { removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hidden); };
  }, [write]);

  return { project, revision, saved, elsewhere, current, create, open, edit, change, files, keep, write };
}
