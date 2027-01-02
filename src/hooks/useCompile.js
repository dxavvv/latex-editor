import { useCallback, useEffect, useRef, useState } from 'react';
import { compile, stopCompiler } from '../tex/compiler.js';

const QUIET = 900;
const NOTHING = { state: 'idle', progress: '', pdf: null, pages: null, problems: [], log: '', failure: null, time: 0, engine: null };

/** Runs TeX, one document at a time. The last good PDF stays on the screen when a later run fails. */
export function useCompile(project, { auto, onSuccess }) {
  const [result, setResult] = useState(NOTHING);
  const job = useRef({ running: false, again: false, files: null, main: null, engine: null, id: null });
  const latest = useRef({});
  latest.current = { project, onSuccess };

  const run = useCallback(async () => {
    const mine = job.current;
    const { project: now } = latest.current;
    if (!now || typeof now.files[now.main] !== 'string') return;
    if (mine.running) { mine.again = true; return; }
    Object.assign(mine, { running: true, again: false, files: now.files, main: now.main, engine: now.engine, id: now.id });
    setResult((old) => ({ ...old, state: 'running', progress: '' }));
    try {
      const done = await compile(now, (progress) => setResult((old) => (old.state === 'running' ? { ...old, progress } : old)));
      if (latest.current.project?.id === now.id) {
        setResult((old) => ({
          ...old, state: done.success ? 'done' : 'failed', problems: done.problems, log: done.log, failure: null, time: done.time, engine: done.engine,
          ...(done.success && { pdf: done.pdf, pages: done.pages }),
        }));
        if (done.success) latest.current.onSuccess?.();
      }
    } catch (error) {
      if (latest.current.project?.id === now.id) setResult((old) => ({ ...old, state: error.cancelled ? 'idle' : 'failed', failure: error.cancelled ? null : error.message, problems: error.cancelled ? old.problems : [] }));
    }
    mine.running = false;
    if (mine.again) run();
  }, []);

  const stop = useCallback(() => { job.current.again = false; stopCompiler(); }, []);

  const id = project?.id;
  useEffect(() => { setResult(NOTHING); if (job.current.running) stop(); }, [id]);

  const { files, main, engine } = project ?? {};
  useEffect(() => {
    const was = job.current;
    if (!auto || !files || (was.files === files && was.main === main && was.engine === engine && was.id === id)) return undefined;
    const timer = setTimeout(run, was.id === id ? QUIET : 0);
    return () => clearTimeout(timer);
  }, [files, main, engine, id, auto]);

  return { ...result, run, stop };
}
