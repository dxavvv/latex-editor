// Shows a PDF with pdf.js. Pages are drawn when they come near the window. A new version of the document replaces the
// old one page by page without flicker, and the place stays where it was.
import { GlobalWorkerOptions, TextLayer, getDocument } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { toPage, toSource } from '../tex/synctex.js';

GlobalWorkerOptions.workerSrc = workerUrl;
const CSS_UNITS = 96 / 72;
const MAX_PIXELS = 16_000_000;
const GAP = 12;
const SAFE_LINK = /^(https?:|mailto:)/i;

export class Viewer {
  constructor(host, { onPage, onSource, onScale }) {
    Object.assign(this, { host, onPage, onSource, onScale });
    this.pages = [];
    this.fit = 'width';
    this.scale = 1;
    this.near = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const page = this.pages[target.dataset.page - 1];
        if (!page || page.element !== target) continue;
        page.near = isIntersecting;
        if (isIntersecting) this.draw(page);
        else this.release(page);
      }
    }, { root: host, rootMargin: '900px 0px' });
    this.resized = new ResizeObserver(() => { if (this.fit) this.rescale(); });
    this.resized.observe(host);
    host.addEventListener('scroll', this.scrolled = () => this.report(), { passive: true });
    host.addEventListener('wheel', this.wheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      this.zoom(this.scale * Math.exp(-event.deltaY / 400));
    }, { passive: false });
  }

  destroy() {
    this.near.disconnect();
    this.resized.disconnect();
    this.host.removeEventListener('scroll', this.scrolled);
    this.host.removeEventListener('wheel', this.wheel);
    this.next = null;
    this.task?.destroy();
    this.host.replaceChildren();
  }

  async show(data, sync) {
    // pdf.js takes the bytes away, and the download still needs them.
    const task = getDocument({ data: data.slice(), isEvalSupported: false, enableXfa: false });
    this.next = task;
    const pdf = await task.promise;
    const sizes = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      sizes.push({ page, width, height });
      if (this.next !== task) { task.destroy(); return; }
    }
    const old = this.task;
    this.task = task;
    this.pdf = pdf;
    this.sync = sync;
    while (this.pages.length > sizes.length) { const { element } = this.pages.pop(); this.near.unobserve(element); element.remove(); }
    sizes.forEach((size, i) => {
      if (this.pages[i]) { this.cancel(this.pages[i]); Object.assign(this.pages[i], size, { drawn: 0 }); return; }
      const element = document.createElement('div');
      element.className = 'pdf-page';
      element.dataset.page = i + 1;
      element.addEventListener('dblclick', (event) => this.toSource(i, event));
      this.host.append(element);
      this.pages.push({ ...size, element, number: i + 1, drawn: 0 });
      this.near.observe(element);
    });
    this.rescale();
    for (const page of this.pages) if (page.near) this.draw(page);
    old?.destroy();
    this.report();
  }

  rescale() {
    const first = this.pages[0];
    if (!first || !this.host.clientWidth) return;
    const width = Math.max(...this.pages.map((p) => p.width));
    if (this.fit) this.scale = Math.max(0.2, Math.min(this.fit === 'page' ? (this.host.clientHeight - 2 * GAP) / first.height / CSS_UNITS : Infinity, (this.host.clientWidth - 2 * GAP) / width / CSS_UNITS));
    const at = this.place();
    for (const page of this.pages) {
      page.element.style.width = `${Math.floor(page.width * this.scale * CSS_UNITS)}px`;
      page.element.style.height = `${Math.floor(page.height * this.scale * CSS_UNITS)}px`;
      page.element.style.setProperty('--total-scale-factor', this.scale * CSS_UNITS);
    }
    if (at) this.host.scrollTop = at.element.offsetTop + at.part * at.element.offsetHeight;
    this.onScale(this.scale);
    clearTimeout(this.redraw);
    this.redraw = setTimeout(() => { for (const page of this.pages) if (page.near) this.draw(page); }, 120);
  }

  zoom(scale) {
    this.fit = null;
    this.scale = Math.min(5, Math.max(0.2, scale));
    this.rescale();
  }

  fitTo(kind) { this.fit = kind; this.rescale(); }

  /** The page at the top of the window and how much of it has gone by. */
  place() {
    const top = this.host.scrollTop;
    const page = this.pages.find((p) => p.element.offsetTop + p.element.offsetHeight > top);
    return page && page.element.offsetHeight ? { element: page.element, number: page.number, part: (top - page.element.offsetTop) / page.element.offsetHeight } : null;
  }

  report() {
    const middle = this.host.scrollTop + this.host.clientHeight / 3;
    const page = this.pages.find((p) => p.element.offsetTop + p.element.offsetHeight > middle) ?? this.pages.at(-1);
    if (page) this.onPage(page.number, this.pages.length);
  }

  cancel(page) { page.job?.cancel(); page.text?.cancel(); page.job = page.text = null; }

  release(page) {
    this.cancel(page);
    page.drawn = 0;
    page.element.replaceChildren();
  }

  async draw(page) {
    const scale = this.scale * CSS_UNITS;
    if (page.drawn === scale || page.drawing === `${this.task.docId}:${scale}`) return;
    this.cancel(page);
    const stamp = page.drawing = `${this.task.docId}:${scale}`;
    const ratio = Math.min(Math.max(1, devicePixelRatio), Math.sqrt(MAX_PIXELS / (page.width * page.height * scale * scale)));
    const viewport = page.page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    try {
      page.job = page.page.render({ canvas, viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] });
      await page.job.promise;
      const container = document.createElement('div');
      container.className = 'pdf-text';
      const [content, notes] = await Promise.all([page.page.getTextContent(), page.page.getAnnotations()]);
      if (page.drawing !== stamp) return;
      page.element.replaceChildren(canvas, container, this.links(notes, viewport), ...page.element.querySelectorAll('.pdf-mark'));
      page.drawn = scale;
      page.text = new TextLayer({ textContentSource: content, container, viewport });
      await page.text.render();
    } catch (error) {
      if (!/Cancelled|Abort/.test(error.name) && page.drawing === stamp) console.error(error);
    } finally {
      if (page.drawing === stamp) page.drawing = null;
    }
  }

  links(notes, viewport) {
    const layer = document.createElement('div');
    layer.className = 'pdf-links';
    for (const note of notes) {
      if (note.subtype !== 'Link' || (!note.dest && !SAFE_LINK.test(note.url ?? ''))) continue;
      const [x1, y1, x2, y2] = [...viewport.convertToViewportPoint(note.rect[0], note.rect[1]), ...viewport.convertToViewportPoint(note.rect[2], note.rect[3])];
      const link = document.createElement('a');
      const percent = (value, whole) => `${(value / whole) * 100}%`;
      Object.assign(link.style, { left: percent(Math.min(x1, x2), viewport.width), top: percent(Math.min(y1, y2), viewport.height), width: percent(Math.abs(x2 - x1), viewport.width), height: percent(Math.abs(y2 - y1), viewport.height) });
      if (note.url) Object.assign(link, { href: note.url, target: '_blank', rel: 'noopener noreferrer', title: note.url });
      else {
        link.href = '#';
        link.addEventListener('click', (event) => { event.preventDefault(); this.follow(note.dest); });
      }
      layer.append(link);
    }
    return layer;
  }

  async follow(dest) {
    const target = typeof dest === 'string' ? await this.pdf.getDestination(dest) : dest;
    if (!target) return;
    const index = typeof target[0] === 'number' ? target[0] : await this.pdf.getPageIndex(target[0]);
    const top = target[1]?.name === 'XYZ' ? target[3] : target[1]?.name === 'FitH' ? target[2] : null;
    const page = this.pages[index];
    if (page) this.scrollTo(index, top === null || top === undefined ? 0 : page.page.getViewport({ scale: 1 }).convertToViewportPoint(0, top)[1] - 20);
  }

  scrollTo(index, y = 0) {
    const page = this.pages[Math.min(Math.max(0, index), this.pages.length - 1)];
    if (page) this.host.scrollTo({ top: page.element.offsetTop - GAP / 2 + Math.max(0, y) * this.scale * CSS_UNITS });
  }

  toSource(index, event) {
    if (!this.sync) return;
    const page = this.pages[index];
    const box = page.element.getBoundingClientRect();
    const found = toSource(this.sync, index + 1, ((event.clientX - box.left) / box.width) * page.width, ((event.clientY - box.top) / box.height) * page.height);
    if (found) this.onSource(found.file, found.line);
  }

  /** Scrolls to what a line of the source produced and marks it for a moment. */
  toLine(file, line) {
    const at = this.sync && toPage(this.sync, file, line);
    const page = at && this.pages[at.page - 1];
    if (!page) return false;
    const height = this.host.clientHeight / this.scale / CSS_UNITS;
    this.scrollTo(at.page - 1, at.y - height / 3);
    this.host.querySelector('.pdf-mark')?.remove();
    const mark = document.createElement('div');
    mark.className = 'pdf-mark';
    Object.assign(mark.style, { left: `${(at.x / page.width) * 100}%`, top: `${(at.y / page.height) * 100}%`, width: `${(at.width / page.width) * 100}%`, height: `${(at.height / page.height) * 100}%` });
    page.element.append(mark);
    mark.addEventListener('animationend', () => mark.remove());
    return true;
  }
}
