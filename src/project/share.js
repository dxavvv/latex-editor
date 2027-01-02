// A project inside a link. Everything after # stays in the browser: no server sees it.
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { cleanPath } from './files.js';

const MAX_LINK = 60_000;
const MAX_TEXT = 20_000_000;

export function toLink(project, address) {
  const files = Object.fromEntries(Object.entries(project.files).filter(([, data]) => typeof data === 'string'));
  const left = Object.keys(project.files).length - Object.keys(files).length;
  const packed = deflateSync(strToU8(JSON.stringify({ name: project.name, main: project.main, engine: project.engine, files })), { level: 9 });
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  const link = `${address.split('#')[0]}#project=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  return { link: link.length > MAX_LINK ? null : link, left };
}

/** The project in a link, or null. Links come from anywhere, so every part is checked. */
export function fromLink(hash) {
  const code = hash.match(/^#project=([\w-]+)$/)?.[1];
  if (!code || code.length > MAX_LINK) return null;
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const out = inflateSync(bytes, { out: new Uint8Array(MAX_TEXT) });
    const data = JSON.parse(strFromU8(out));
    const files = {};
    for (const [path, text] of Object.entries(data.files)) {
      const clean = cleanPath(path);
      if (clean && typeof text === 'string') files[clean] = text;
    }
    if (!Object.hasOwn(files, data.main)) return null;
    return { name: String(data.name || 'Shared project').slice(0, 100), main: data.main, engine: ['pdflatex', 'xelatex'].includes(data.engine) ? data.engine : 'auto', files };
  } catch { return null; }
}
