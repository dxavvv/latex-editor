import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/libertinus-serif/400.css';
import '@fontsource/libertinus-serif/400-italic.css';
import '@fontsource/libertinus-serif/700.css';
import '@fontsource/libertinus-serif/700-italic.css';
import 'katex/dist/katex.min.css';
import './style.css';
import './paper.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);

if (import.meta.env.PROD) {
  navigator.serviceWorker?.register('./sw.js').then(
    // Files that arrived before the worker did are asked for once more, now into its cache.
    () => navigator.serviceWorker.ready.then(() => { if (!navigator.serviceWorker.controller) performance.getEntriesByType('resource').filter((r) => r.name.startsWith(location.origin) && !r.name.includes('/tex/')).forEach((r) => fetch(r.name).catch(() => {})); }),
    () => {},
  );
}
