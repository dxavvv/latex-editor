// Packages of TeX Live as they are on the site: one .tar.xz each. They stay in memory while the editor is open; between
// visits the cache of the browser keeps the archives. The engine used to store every file by itself, which took seconds.
import { XzReadableStream } from 'xzwasm';
import { treePath, untar } from './archive.js';

async function unpack(archive) {
  const reader = new XzReadableStream(new Blob([archive]).stream()).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // The decoder uses its buffer again for the next piece.
    chunks.push(value.slice());
    size += value.length;
  }
  const data = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { data.set(chunk, at); at += chunk.length; }
  return new Map([...untar(data)].map(([name, body]) => [treePath(name), body]).filter(([path]) => path));
}

export class Packages {
  constructor(base, names) {
    this.base = base;
    this.names = names;
    this.loading = new Map();
    this.loaded = new Map();
    this.queue = Promise.resolve();
  }

  has(name) { return this.names.has(name); }

  /** A Map from path to bytes. A failure is not remembered, so the next run asks again. */
  load(name) {
    if (!this.loading.has(name)) {
      const job = this.fetch(name).then((files) => { this.loaded.set(name, files); return files; });
      job.catch(() => this.loading.delete(name));
      this.loading.set(name, job);
    }
    return this.loading.get(name);
  }

  async fetch(name) {
    const response = await fetch(`${this.base}/api/texlive/${name}`);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const archive = await response.arrayBuffer();
    // The decoder cannot work on two archives at the same time.
    const job = this.queue.then(() => unpack(archive));
    this.queue = job.catch(() => {});
    return job;
  }
}
