import { useEffect, useRef, useState } from 'react';

const DELAY = 250;
const TIMEOUT = 30000;

/**
 * Renders in a worker, so typing stays smooth. Only the latest text waits while
 * the worker is busy; a render that never ends restarts the worker.
 */
export function useRender(source, files) {
  const [state, setState] = useState({ html: '', warnings: [], failure: null, busy: true });
  const job = useRef({ worker: null, running: false, pending: null, timer: 0, id: 0 });
  const api = useRef(null);

  if (!api.current) {
    const current = job.current;
    const start = () => {
      current.worker = new Worker(new URL('../render.worker.js', import.meta.url), { type: 'module' });
      current.worker.onmessage = ({ data }) => {
        clearTimeout(current.timer);
        current.running = false;
        // On a failure keep the last good preview on screen.
        setState((old) => (data.failure
          ? { ...old, failure: data.failure, busy: !!current.pending }
          : { html: data.html, warnings: data.warnings, failure: null, busy: !!current.pending }));
        next();
      };
    };
    const stop = () => {
      clearTimeout(current.timer);
      current.worker?.terminate();
      current.worker = null;
      current.running = false;
    };
    const next = () => {
      if (current.running || !current.pending) return;
      if (!current.worker) start();
      current.running = true;
      current.worker.postMessage({ id: ++current.id, ...current.pending });
      current.pending = null;
      current.timer = setTimeout(() => {
        stop();
        setState((old) => ({ ...old, failure: 'Rendering took too long and was stopped.', busy: false }));
        next();
      }, TIMEOUT);
    };
    api.current = {
      request(input) {
        current.pending = input;
        setState((old) => ({ ...old, busy: true }));
        next();
      },
      stop,
    };
  }

  useEffect(() => () => api.current.stop(), []);
  useEffect(() => {
    const timer = setTimeout(() => api.current.request({ source, files }), DELAY);
    return () => clearTimeout(timer);
  }, [source, files]);

  return state;
}
