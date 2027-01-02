// A project is a set of files: text as strings, everything else as bytes.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const TEXT = /\.(tex|ltx|bib|sty|cls|bst|txt|md|csv|tsv|dat|def|cfg|clo|fd|tikz|pgf|bbl|ist|lua|json|gitignore)$/i;
const IMAGE = /\.(png|jpe?g|pdf|eps)$/i;
/** What a TeX run leaves behind. Overleaf and local folders often contain these; they only confuse a new run. */
const LEFTOVER = /\.(aux|log|out|toc|lof|lot|blg|fls|fdb_latexmk|synctex(\.gz)?|nav|snm|vrb|bcf|run\.xml)$/i;
const MAX_UNPACKED = 200e6;

export const isText = (path) => TEXT.test(path) || !/\.[^/.]+$/.test(path);
export const isImage = (path) => IMAGE.test(path);
export const isTex = (path) => /\.(tex|ltx|tikz)$/i.test(path);

/** A clean relative path, or null if the name cannot be used. */
export function cleanPath(path) {
  const parts = String(path).replace(/\\/g, '/').split('/').map((p) => p.trim()).filter((p) => p && p !== '.');
  // Reserved on purpose: TeX reads some of these characters as commands.
  if (!parts.length || parts.some((p) => p === '..' || /[\u0000-\u001f%#{}~^$&"|<>*?:]/.test(p))) return null;
  return parts.join('/');
}

/** The file to compile: one with \documentclass, closest to the top, preferably called main. */
export function guessMain(files) {
  const roots = Object.keys(files).filter((p) => /\.(tex|ltx)$/i.test(p) && /^[^%\n]*\\documentclass/m.test(files[p]));
  const rank = (p) => p.split('/').length * 10 - (/(^|\/)(main|paper|thesis|document)\.tex$/i.test(p) ? 5 : 0);
  return roots.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0] ?? Object.keys(files).find(isTex) ?? null;
}

const decode = (bytes) => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1250').decode(bytes); }
};

export const fromBytes = (path, bytes) => (isText(path) ? decode(bytes).replace(/\r\n?/g, '\n') : bytes);

export function unzip(bytes) {
  let size = 0;
  const entries = unzipSync(bytes, {
    filter: (file) => {
      size += file.originalSize;
      if (size > MAX_UNPACKED) throw new Error('The archive is too large (more than 200 MB unpacked).');
      return !file.name.endsWith('/') && !/(^|\/)(__MACOSX|\.git|\.DS_Store|Thumbs\.db)(\/|$)/.test(file.name) && !LEFTOVER.test(file.name);
    },
  });
  const files = {};
  const names = Object.keys(entries);
  // Archives of a folder hold everything below that one folder.
  const top = names[0]?.split('/')[0];
  const nested = names.length > 0 && names.every((n) => n.startsWith(`${top}/`));
  for (const name of names) {
    const path = cleanPath(nested ? name.slice(top.length + 1) : name);
    if (path) files[path] = fromBytes(path, entries[name]);
  }
  return files;
}

export function zip(files) {
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [path, typeof data === 'string' ? strToU8(data) : data])), { level: 6 });
}

export const sizeOf = (data) => (typeof data === 'string' ? strToU8(data).length : data.length);
export { strFromU8, strToU8 };

/** Folders first, then files, both by name. */
export function tree(paths) {
  const root = { folders: new Map(), files: [] };
  for (const path of paths) {
    const parts = path.split('/');
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!node.folders.has(part)) node.folders.set(part, { folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
    node.files.push({ name: parts.at(-1), path });
  }
  const sorted = (node, prefix = '') => [
    ...[...node.folders].sort(([a], [b]) => a.localeCompare(b)).map(([name, child]) => ({ name, path: prefix + name, children: sorted(child, `${prefix}${name}/`) })),
    ...node.files.sort((a, b) => a.name.localeCompare(b.name)),
  ];
  return sorted(root);
}
