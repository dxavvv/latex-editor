// LaTeX source -> HTML for the preview. A practical subset of LaTeX, not a TeX engine:
// unknown commands and environments produce a warning, never a blank page.
import { printRaw } from '@unified-latex/unified-latex-util-print-raw';
import katex from 'katex';
import { checkBalance } from './check.js';
import { collectDefinitions, expand, katexMacros } from './macros.js';
import { attached, braceArgs, envName, isSpace, isString, lineOf, splitNodes, takeArgument, takeBracket } from './nodes.js';
import { fileKey, parseSource } from './source.js';
import { STRINGS } from './strings.js';
import * as T from './tables.js';

export const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const safeUrl = (url) => (/^(https?:|mailto:)/i.test(url) ? url : null);
const slug = (key) => `tx-${key.replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
const isBreak = (node) => node.type === 'macro' && (node.content === '\\' || node.content === 'tabularnewline' || node.content === 'newline');

const SYMBOLS = {
  LaTeX: '<span class="latex">L<sup>a</sup>T<sub>e</sub>X</span>', TeX: '<span class="latex">T<sub>e</sub>X</span>',
  ldots: '…', dots: '…', textellipsis: '…', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^',
  textendash: '–', textemdash: '—', textless: '&lt;', textgreater: '&gt;', textbar: '|', textbullet: '•', textquotedbl: '"',
  S: '§', P: '¶', copyright: '©', dag: '†', ddag: '‡', euro: '€', EUR: '€', pounds: '£', textdegree: '°', degree: '°',
  textregistered: '®', texttrademark: '™', slash: '/', '%': '%', '&': '&amp;', _: '_', '#': '#', $: '$', '{': '{', '}': '}',
  ',': '\u2009', ';': '\u2004', ':': '\u2005', '!': '', ' ': ' ', quad: '\u2003', qquad: '\u2003\u2003', enspace: '\u2002',
  thinspace: '\u2009', space: ' ', '/': '', '@': '', '-': '', i: 'ı', j: 'ȷ', l: 'ł', L: 'Ł', o: 'ø', O: 'Ø', ss: 'ß',
  ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å',
};
const ACCENTS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', u: '\u0306', v: '\u030c', H: '\u030b', c: '\u0327', k: '\u0328', r: '\u030a', d: '\u0323', b: '\u0331' };
const WRAP = {
  textbf: ['<strong>', '</strong>'], textit: ['<em>', '</em>'], emph: ['<em>', '</em>'], textsl: ['<em>', '</em>'],
  texttt: ['<code>', '</code>'], textsc: ['<span class="sc">', '</span>'], textsf: ['<span class="sf">', '</span>'],
  underline: ['<u>', '</u>'], textsuperscript: ['<sup>', '</sup>'], textsubscript: ['<sub>', '</sub>'],
  textrm: ['', ''], textup: ['', ''], textnormal: ['', ''], text: ['', ''], mbox: ['<span class="nowrap">', '</span>'],
  fbox: ['<span class="box">', '</span>'],
};
const DECLARATIONS = {
  bfseries: 'bold', bf: 'bold', itshape: 'italic', it: 'italic', em: 'italic', slshape: 'italic', sl: 'italic',
  ttfamily: 'mono', tt: 'mono', rm: 'rm', scshape: 'sc', sc: 'sc', sffamily: 'sf', rmfamily: 'rm', upshape: 'rm', normalfont: 'rm',
  tiny: 'tiny', scriptsize: 'scriptsize', footnotesize: 'footnotesize', small: 'small', normalsize: 'normalsize',
  large: 'large', Large: 'Large', LARGE: 'LARGE', huge: 'huge', Huge: 'Huge',
  centering: 'center', raggedleft: 'flushright', raggedright: 'flushleft',
};
// Commands with no visible effect in the preview, with the number of {arguments} they take.
const IGNORED = {
  noindent: 0, indent: 0, protect: 0, relax: 0, frontmatter: 0, mainmatter: 0, backmatter: 0, sloppy: 0, fussy: 0,
  raggedbottom: 0, flushbottom: 0, hfill: 0, vfill: 0, hfil: 0, null: 0, onehalfspacing: 0, singlespacing: 0,
  doublespacing: 0, allowdisplaybreaks: 0, qed: 0, qedhere: 0, notag: 0, nonumber: 0, leavevmode: 0, linebreak: 0,
  nolinebreak: 0, nopagebreak: 0, smallbreak: 0, medbreak: 0, bigbreak: 0, hrulefill: 0, strut: 0, FloatBarrier: 0,
  vspace: 1, hspace: 1, pagestyle: 1, thispagestyle: 1, pagenumbering: 1, graphicspath: 1,
  usetikzlibrary: 1, pgfplotsset: 1, tikzset: 1, hypersetup: 1, geometry: 1, phantom: 1, hphantom: 1, vphantom: 1,
  theoremstyle: 1, newtheoremstyle: 9, urlstyle: 1, titleformat: 5, titlespacing: 4, captionsetup: 1, setlist: 1,
  usepackage: 1, emergencystretch: 0, thepage: 0, newblock: 0, bibliographystyle: 1, newenvironment: 3, renewenvironment: 3, selectlanguage: 1, index: 1, linespread: 1, rowcolor: 1, noalign: 1,
  setlength: 2, addtolength: 2, setcounter: 2, addtocounter: 2, markboth: 2, addcontentsline: 3,
};
const PAGE_BREAKS = new Set(['newpage', 'clearpage', 'cleardoublepage', 'pagebreak']);
const SKIPS = new Set(['medskip', 'bigskip', 'smallskip']);
const HEADINGS = { part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, subparagraph: 6 };
const THEOREMS = ['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'remark', 'example', 'conjecture'];
const PLAIN_ENVS = new Set(['document', 'titlepage', 'subequations', 'small', 'footnotesize', 'large', 'sloppypar', 'samepage', 'appendices', 'threeparttable']);
const ALIGNED_ENVS = { center: 'center', flushright: 'flushright', flushleft: 'flushleft', quote: 'quote', quotation: 'quote', verse: 'quote' };
// Layout environments whose first {argument} is a setting, not text.
const BOXED_ENVS = new Set(['minipage', 'multicols', 'spacing', 'adjustbox']);
const MATH_ENVS = new Set(['equation', 'align', 'gather', 'multline', 'flalign', 'eqnarray', 'alignat', 'displaymath', 'math']);

const ligatures = (text) => text
  .replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/,,/g, '„')
  .replace(/`/g, '‘').replace(/'/g, '’').replace(/~/g, '\u00a0');

const cache = new Map();
const CACHE_LIMIT = 6000;
const LABEL = /\\label\s*\{([^{}]*)\}/g;

/** Splits display math at its own "\\", not at those of a nested matrix. */
export function splitRows(tex) {
  const rows = [''];
  let depth = 0;
  for (const [token] of tex.matchAll(/\\begin\b|\\end\b|\\\\(\*?\s*\[[^\]]*\])?|\\[\s\S]|[{}]|[^\\{}]+|\\/g)) {
    if (token === '{' || token === '\\begin') depth++;
    else if (token === '}' || token === '\\end') depth--;
    if (depth === 0 && token.startsWith('\\\\')) rows.push('');
    else rows[rows.length - 1] += token;
  }
  return rows;
}

class Renderer {
  constructor(lang, macros = {}) {
    this.macros = macros;
    this.macroKey = Object.entries(macros).map(([k, v]) => `${k}=${v.cacheKey ?? v}`).join(';');
    this.colors = new Map();
    this.affiliations = [];
    this.t = STRINGS[lang];
    this.warnings = new Map();
    this.counters = { equation: 0, figure: 0, table: 0, footnote: 0 };
    this.headings = [0, 0, 0, 0, 0, 0, 0];
    this.hasChapters = false;
    this.appendix = false;
    this.within = {}; // counter -> 'section' | 'chapter'
    this.theorems = new Map();
    this.labels = new Map();
    this.current = '';
    this.bib = new Map();
    this.footnotes = [];
    this.toc = [];
    this.meta = {};
  }

  warn(message, line = null) {
    if (!this.warnings.has(message)) this.warnings.set(message, { message, line });
  }

  // ---- numbering ----

  prefix(counter) {
    const unit = this.within[counter];
    if (!unit) return '';
    return `${this.headingNumber(HEADINGS[unit])}.`;
  }

  headingNumber(level) {
    const first = this.hasChapters ? 1 : 2;
    const parts = this.headings.slice(first, level + 1);
    if (!parts.length) return String(this.headings[level]);
    if (this.appendix) parts[0] = String.fromCharCode(64 + (parts[0] || 1));
    return parts.join('.');
  }

  step(counter) {
    this.counters[counter] = (this.counters[counter] ?? 0) + 1;
    return `${this.prefix(counter)}${this.counters[counter]}`;
  }

  label(node, nodes, i, value = this.current) {
    const { args, next } = braceArgs(node, nodes, i, 1);
    if (args[0]) this.labels.set(printRaw(args[0]), value);
    return next;
  }

  // ---- output ----

  /** Turns a node list into segments: {html, line}, {html, block}, or {par}. */
  walk(nodes, out = []) {
    let text = '';
    let textLine = null;
    const flush = () => {
      if (text) out.push({ html: escapeHtml(ligatures(text)), line: textLine });
      text = '';
      textLine = null;
    };
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.type === 'string') {
        text += node.content;
        textLine ??= lineOf(node);
      } else if (node.type === 'whitespace') {
        text += ' ';
      } else if (node.type === 'comment') {
        if (node.leadingWhitespace) text += ' ';
      } else if (node.type === 'parbreak') {
        flush();
        out.push({ par: true });
      } else if (node.type === 'macro' && node.content in DECLARATIONS) {
        flush();
        const style = DECLARATIONS[node.content];
        for (const part of this.walk(nodes.slice(i + 1))) {
          if (part.par) out.push(part);
          else if (part.block) out.push({ ...part, html: `<div class="${style}">${part.html}</div>` });
          else out.push({ ...part, html: `<span class="${style}">${part.html}</span>` });
        }
        return out;
      } else if (node.type === 'macro' && node.content === 'color') {
        flush();
        const { args, next } = braceArgs(node, nodes, i, 1);
        const rest = this.inline(nodes.slice(next));
        out.push({ html: this.colored(args[0], rest) });
        return out;
      } else {
        flush();
        i = this.node(node, nodes, i, out) - 1;
      }
    }
    flush();
    return out;
  }

  blocks(nodes) {
    let html = '';
    let run = [];
    const close = () => {
      const inner = run.map((p) => p.html).join('').trim();
      if (inner) {
        const line = run.find((p) => p.line)?.line;
        html += `<p${line ? ` data-line="${line}"` : ''}>${inner}</p>`;
      }
      run = [];
    };
    for (const part of this.walk(nodes)) {
      if (part.par) close();
      else if (part.block) {
        close();
        html += part.line ? `<div data-line="${part.line}">${part.html}</div>` : part.html;
      } else run.push(part);
    }
    close();
    return html;
  }

  inline(nodes) {
    return this.walk(nodes ?? []).map((p) => (p.par ? ' ' : p.html)).join('').trim();
  }

  colored(colorArg, inner) {
    const name = colorArg ? printRaw(colorArg).trim() : '';
    const value = this.colors.get(name) ?? name;
    return /^([a-zA-Z]+|#[0-9a-fA-F]{6})$/.test(value) ? `<span style="color:${value}">${inner}</span>` : inner;
  }

  math(tex, display, line) {
    // Formulas repeat and rarely change between keystrokes, so results are cached.
    const key = `${display ? 'D' : 'I'}${this.macroKey}\u0001${tex}`;
    let result = cache.get(key);
    if (!result) {
      try {
        const options = { displayMode: display, throwOnError: true, strict: false, trust: false, macros: { ...this.macros }, maxExpand: 500, maxSize: 50 };
        result = { html: katex.renderToString(tex, options) };
      } catch (error) {
        result = { html: `<code class="math-error">${escapeHtml(tex)}</code>`, error: `math: ${error.message.replace(/^KaTeX parse error: /, '').slice(0, 140)}` };
      }
      if (cache.size >= CACHE_LIMIT) cache.clear();
      cache.set(key, result);
    }
    if (result.error) this.warn(result.error, line);
    return result.html;
  }

  /** Renders the node at index i and returns the index to continue from. */
  node(node, nodes, i, out) {
    const line = lineOf(node);
    const inline = (html) => out.push({ html, line });
    const block = (html) => out.push({ html, line, block: true });

    if (node.type === 'group') {
      this.walk(node.content, out);
    } else if (node.type === 'inlinemath') {
      inline(this.math(node.raw ?? printRaw(node.content), false, line));
    } else if (node.type === 'displaymath') {
      block(this.displayMath('displaymath', node, line));
    } else if (node.type === 'verb') {
      inline(`<code>${escapeHtml(node.content)}</code>`);
    } else if (node.type === 'verbatim') {
      block(`<pre>${escapeHtml(String(node.content).replace(/^\r?\n/, ''))}</pre>`);
    } else if (node.type === 'environment' || node.type === 'mathenv') {
      this.environment(node, out);
    } else if (node.type === 'macro') {
      return this.macro(node, nodes, i, inline, block, out);
    }
    return i + 1;
  }

  macro(node, nodes, i, inline, block, out) {
    const name = node.content;
    const line = lineOf(node);
    const one = () => braceArgs(node, nodes, i, 1);
    const info = attached(node);

    if (name in ACCENTS && !(name in SYMBOLS)) {
      let target = info.braces[0];
      let next = i + 1;
      if (!target) ({ content: target, next } = takeArgument(nodes, i + 1));
      const first = target?.[0];
      let base = first?.type === 'macro' ? SYMBOLS[first.content] ?? '' : first?.content ?? '';
      base = base === 'ı' ? 'i' : String(base);
      inline(escapeHtml((base.slice(0, 1) + ACCENTS[name] + base.slice(1)).normalize('NFC')));
      return next;
    }
    if (name in SYMBOLS) { inline(SYMBOLS[name]); return i + 1; }
    if (name === 'today') { inline(escapeHtml(this.today())); return i + 1; }
    if (name in WRAP) {
      const { args, next } = one();
      const [open, close] = WRAP[name];
      inline(open + this.inline(args[0]) + close);
      return next;
    }
    if (name in HEADINGS) return this.heading(node, nodes, i, block);
    if (name === '\\' || name === 'newline' || name === 'tabularnewline') { inline('<br>'); return takeBracket(nodes, i + 1).next; }
    if (name === 'par') { out.push({ par: true }); return i + 1; }
    if (PAGE_BREAKS.has(name)) { block('<div class="page-break"></div>'); return takeBracket(nodes, i + 1).next; }
    if (SKIPS.has(name)) { block(`<div class="${name}"></div>`); return i + 1; }
    if (name === 'hrule' || name === 'rule') { block('<hr>'); return braceArgs(node, nodes, i, name === 'rule' ? 2 : 0).next; }
    if (name === 'label') return this.label(node, nodes, i);
    if (['ref', 'eqref', 'autoref', 'cref', 'Cref', 'pageref'].includes(name)) {
      const { args, next } = one();
      const key = args[0] ? printRaw(args[0]) : '';
      inline(`\u0000ref:${name}:${encodeURIComponent(key)}\u0000`);
      return next;
    }
    if (['cite', 'citep', 'citet', 'parencite', 'textcite'].includes(name)) {
      const { args, next } = one();
      const keys = args[0] ? printRaw(args[0]).split(',').map((k) => k.trim()).filter(Boolean) : [];
      const note = info.brackets.length ? this.inline(info.brackets.at(-1)) : '';
      inline(`\u0000cite:${encodeURIComponent(keys.join(','))}:${encodeURIComponent(note)}\u0000`);
      return next;
    }
    if (name === 'footnote' || name === 'thanks') {
      const { args, next } = one();
      const n = ++this.counters.footnote;
      this.footnotes.push(`<li id="tx-fn${n}">${this.inline(args[0])}</li>`);
      inline(`<sup class="fn"><a href="#tx-fn${n}">${n}</a></sup>`);
      return next;
    }
    if (name === 'url' || name === 'href') {
      const { args, next } = braceArgs(node, nodes, i, name === 'url' ? 1 : 2);
      const url = args[0] ? printRaw(args[0]).replace(/\\([%#&_])/g, '$1').trim() : '';
      const label = name === 'url' ? `<code>${escapeHtml(url)}</code>` : this.inline(args[1]);
      inline(safeUrl(url) ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label);
      return next;
    }
    if (name === 'textcolor') {
      const { args, next } = braceArgs(node, nodes, i, 2);
      inline(this.colored(args[0], this.inline(args[1])));
      return next;
    }
    if (name === 'definecolor') {
      const { args, next } = braceArgs(node, nodes, i, 3);
      const [color, model, value] = args.map((a) => printRaw(a).replace(/\s/g, ''));
      if (model === 'HTML' && /^[0-9a-fA-F]{6}$/.test(value)) this.colors.set(color, `#${value}`);
      return next;
    }
    if (name === 'fcolorbox' || name === 'colorbox') {
      const { args, next } = braceArgs(node, nodes, i, name === 'fcolorbox' ? 3 : 2);
      inline(`<span class="box">${this.inline(args.at(-1))}</span>`);
      return next;
    }
    if (['affiliation', 'address', 'email', 'institute'].includes(name)) {
      const { args, next } = one();
      const text = this.inline(args[0]);
      if (text) this.affiliations.push(text);
      return next;
    }
    if (name === 'subjclass') {
      const { args, next } = one();
      block(`<p><b>MSC:</b> ${this.inline(args[0])}</p>`);
      return next;
    }
    if (name === 'ensuremath') {
      const { args, next } = one();
      const given = node.args?.find((a) => a.openMark === '{')?.raw ?? nodes[next - 1]?.raw;
      inline(this.math(given ?? printRaw(args[0] ?? []), false, line));
      return next;
    }
    if (name === 'includegraphics') {
      const { args, next } = one();
      this.warn('images are not loaded in the preview', line);
      inline(`<span class="graphic">image: ${escapeHtml(args[0] ? printRaw(args[0]) : '')}</span>`);
      return next;
    }
    if (name === 'caption') {
      const { args, next } = one();
      const kind = this.float ?? 'figure';
      this.current = this.step(kind);
      block(`<figcaption><b>${this.t[kind]} ${this.current}.</b> ${this.inline(args[0])}</figcaption>`);
      return next;
    }
    if (['title', 'author', 'date'].includes(name)) {
      const { args, next } = one();
      if (name === 'author' && this.meta.author) this.meta.author.push(args[0] ?? []);
      else this.meta[name] = name === 'author' ? [args[0] ?? []] : args[0] ?? [];
      return next;
    }
    if (name === 'maketitle') { block(this.title()); return i + 1; }
    if (name === 'tableofcontents') { block('\u0000toc\u0000'); return i + 1; }
    if (name === 'keywords') {
      const { args, next } = one();
      block(`<p><b>${this.t.keywords}:</b> ${this.inline(args[0])}</p>`);
      return next;
    }
    if (name === 'appendix') { this.appendix = true; this.headings.fill(0); return i + 1; }
    if (name === 'numberwithin') {
      const { args, next } = braceArgs(node, nodes, i, 2);
      if (args[1]) this.within[printRaw(args[0])] = printRaw(args[1]);
      return next;
    }
    if (name === 'newtheorem') return this.newTheorem(node, nodes, i);
    if (name === 'bibliography' || name === 'printbibliography') {
      this.warn(`\\${name}: BibTeX files are not read`, line);
      return braceArgs(node, nodes, i, name === 'bibliography' ? 1 : 0).next;
    }
    if (name === 'item') { inline('• '); return i + 1; }
    if (name === 'begin' || name === 'end') return braceArgs(node, nodes, i, 1).next;
    if (name in IGNORED) return takeBracket(nodes, braceArgs(node, nodes, i, IGNORED[name]).next).next;

    this.warn(`unknown command \\${name}`, line);
    for (const part of info.braces) this.walk(part, out);
    if (info.body.length) this.walk(info.body, out);
    return i + 1;
  }

  newTheorem(node, nodes, i) {
    const info = attached(node);
    const parts = info.braces.map((p) => printRaw(p));
    const [env, heading] = parts;
    if (env && heading) {
      const [first, second] = info.brackets.map((p) => printRaw(p));
      // \newtheorem{env}[shared]{Name} shares a counter; \newtheorem{env}{Name}[unit] resets with a unit.
      const sharedFirst = first && !(first in HEADINGS);
      const counter = sharedFirst ? this.theorems.get(first)?.counter ?? first : info.star ? null : env;
      const unit = second ?? (first in HEADINGS ? first : null);
      if (counter && unit) this.within[counter] = unit;
      this.theorems.set(env, { heading: this.inline(info.braces[1]), counter });
    }
    return i + 1;
  }

  theorem(name) {
    const known = this.theorems.get(name);
    if (known) return known;
    const base = name.replace(/\*$/, '');
    if (!THEOREMS.includes(base)) return null;
    return { heading: this.t[base], counter: name.endsWith('*') ? null : 'theorem' };
  }

  heading(node, nodes, i, block) {
    const name = node.content;
    const level = HEADINGS[name];
    let star = attached(node).star;
    let next = i + 1;
    let content = attached(node).braces.at(-1);
    if (!content) {
      if (isString(nodes[next], '*')) { star = true; next++; }
      ({ args: [content], next } = braceArgs(node, nodes, next - 1, 1));
    }
    if (name === 'chapter') this.hasChapters = true;
    let number = '';
    if (!star && level >= 1 && level <= 4) {
      this.headings[level]++;
      this.headings.fill(0, level + 1);
      for (const [counter, unit] of Object.entries(this.within)) if (HEADINGS[unit] === level) this.counters[counter] = 0;
      number = this.headingNumber(level);
      this.current = number;
    }
    const title = this.inline(content);
    const id = `tx-h${this.toc.length}`;
    if (level <= 4) this.toc.push({ level, id, number, title });
    const tag = `h${Math.min(6, Math.max(2, level + (this.hasChapters ? 1 : 0)))}`;
    block(`<${tag} id="${id}"${level >= 5 ? ' class="run-in"' : ''}>${number ? `<span class="number">${number}</span>` : ''}${title}</${tag}>`);
    return next;
  }

  today() {
    return new Date().toLocaleDateString(this.t.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  }

  title() {
    const { title, author, date } = this.meta;
    const authors = (author ?? [])
      .flatMap((a) => splitNodes(a, (n) => n.type === 'macro' && n.content === 'and'))
      .map((a) => `<div class="author">${this.inline(a)}</div>`).join('');
    const when = date ? this.inline(date) : escapeHtml(this.today());
    const affiliations = this.affiliations.map((a) => `<div class="affiliation">${a}</div>`).join('');
    return `<header class="title">${title ? `<h1>${this.inline(title)}</h1>` : ''}<div class="authors">${authors}</div>${affiliations}${when ? `<div class="date">${when}</div>` : ''}</header>`;
  }

  environment(node, out) {
    const name = envName(node);
    const base = name.replace(/\*$/, '');
    const line = lineOf(node);
    const block = (html) => out.push({ html, line, block: true });
    const content = Array.isArray(node.content) ? node.content : [];
    const theorem = this.theorem(name);

    if (MATH_ENVS.has(base)) {
      block(this.displayMath(name, node, line));
    } else if (name in ALIGNED_ENVS) {
      block(`<div class="${ALIGNED_ENVS[name]}">${this.blocks(content)}</div>`);
    } else if (name === 'abstract') {
      block(`<section class="abstract"><h3>${this.t.abstract}</h3>${this.blocks(content)}</section>`);
    } else if (name === 'itemize' || name === 'enumerate' || name === 'description') {
      block(this.list(node));
    } else if (name === 'tabular' || name === 'tabular*' || name === 'tabularx' || name === 'longtable') {
      block(T.table(this, node));
    } else if (base === 'figure' || base === 'table') {
      const before = this.float;
      this.float = base;
      block(`<figure>${this.blocks(takeBracket(content, 0).content ? content.slice(takeBracket(content, 0).next) : content)}</figure>`);
      this.float = before;
    } else if (name === 'thebibliography') {
      block(this.bibliography(content));
    } else if (base === 'proof') {
      const optional = takeBracket(content, 0);
      const heading = optional.content ? this.inline(optional.content) : this.t.proof;
      const body = this.blocks(content.slice(optional.next));
      const qed = '<span class="qed">□</span>';
      // The mark ends the last paragraph, or gets its own line after a formula or list.
      const marked = body.endsWith('</p>') ? `${body.slice(0, -4)}${qed}</p>` : `${body}<p>${qed}</p>`;
      block(`<div class="proof"><em class="head">${heading}.</em> ${marked}</div>`);
    } else if (theorem) {
      const optional = takeBracket(content, 0);
      const number = theorem.counter ? this.step(theorem.counter) : '';
      if (number) this.current = number;
      const note = optional.content ? ` (${this.inline(optional.content)})` : '';
      const plain = /definition|remark|example|definicja|uwaga|przyk/i.test(`${name} ${theorem.heading}`);
      block(`<div class="theorem${plain ? ' upright' : ''}"><b class="head">${theorem.heading}${number ? ` ${number}` : ''}${note}.</b> ${this.blocks(content.slice(optional.next))}</div>`);
    } else if (name === 'tikzpicture' || name === 'picture' || name === 'pspicture') {
      this.warn(`${name} drawings are not shown in the preview`, line);
      block(`<div class="graphic">${name} drawing</div>`);
    } else if (BOXED_ENVS.has(name)) {
      let at = takeBracket(content, 0).next;
      const argument = takeArgument(content, at);
      if (content.slice(at).find((n) => !isSpace(n))?.type === 'group') at = argument.next;
      block(this.blocks(content.slice(at)));
    } else if (name === 'comment') {
      // nothing to show
    } else {
      if (!PLAIN_ENVS.has(name)) this.warn(`unknown environment ${name}`, line);
      block(this.blocks(content));
    }
  }

  list(node) {
    const name = envName(node);
    let content = node.content;
    let option = attached(node).brackets[0];
    if (!option) {
      const optional = takeBracket(content, 0);
      if (optional.content) { option = optional.content; content = content.slice(optional.next); }
    }
    const items = content.filter((n) => n.type === 'macro' && n.content === 'item');
    const depth = (this.listDepth = (this.listDepth ?? 0) + 1);
    const before = this.current;
    let count = 0;
    const html = items.map((item) => {
      const info = attached(item);
      let marker;
      if (info.brackets.length) marker = this.inline(info.brackets[0]);
      else if (name === 'enumerate') {
        const text = T.enumLabel(option ? printRaw(option) : null, depth, ++count);
        this.current = text.replace(/[().]/g, '');
        marker = escapeHtml(text);
      } else marker = name === 'itemize' ? ['•', '–', '∗', '·'][(depth - 1) % 4] : '';
      const body = this.blocks(info.body);
      const line = lineOf(item);
      return name === 'description'
        ? `<dt>${marker}</dt><dd>${body}</dd>`
        : `<li${line ? ` data-line="${line}"` : ''}><span class="marker">${marker}</span><div>${body}</div></li>`;
    }).join('');
    this.listDepth--;
    this.current = before;
    return name === 'description' ? `<dl>${html}</dl>` : `<ul class="list">${html}</ul>`;
  }

  bibliography(content) {
    let n = 0;
    const items = content.filter((x) => x.type === 'macro' && x.content === 'bibitem').map((item) => {
      const info = attached(item);
      const key = info.braces[0] ? printRaw(info.braces[0]) : String(n);
      const mark = info.brackets.length ? this.inline(info.brackets[0]) : String(++n);
      this.bib.set(key, mark);
      return `<li id="${slug(`bib-${key}`)}"><span class="marker">[${mark}]</span><div>${this.inline(info.body)}</div></li>`;
    });
    return `<h2>${this.t.references}</h2><ul class="list bibliography">${items.join('')}</ul>`;
  }

  displayMath(name, node, line) {
    const base = name.replace(/\*$/, '');
    const numbered = !name.endsWith('*') && base !== 'displaymath' && base !== 'math';
    let body = node.raw ?? printRaw(node.content);
    const number = (tex) => {
      const labels = [...tex.matchAll(LABEL)].map((m) => m[1]);
      const skip = /\\(notag|nonumber)\b/.test(tex);
      const tag = /\\tag\*?\s*\{([^{}]*)\}/.exec(tex)?.[1];
      let value = tag;
      if (!value && numbered && !skip) value = this.step('equation');
      for (const key of labels) this.labels.set(key, value ?? this.current);
      const clean = tex.replace(LABEL, '').replace(/\\(notag|nonumber)\b/g, '').trim();
      return value && !tag ? `${clean}\\tag{${value}}` : clean;
    };

    if (['align', 'flalign', 'gather', 'eqnarray', 'alignat'].includes(base)) {
      let columns = '';
      if (base === 'alignat') {
        columns = /^\s*\{\d+\}/.exec(body)?.[0].trim() ?? '{2}';
        body = body.replace(/^\s*\{\d+\}/, '');
      }
      const tex = splitRows(body).filter((row) => row.trim()).map((row) =>
        number(base === 'eqnarray' ? row.replace(/&\s*(=|\\leq?|\\geq?|<|>|\\approx|\\equiv)\s*&/, '&$1 ') : row)).join(' \\\\ ');
      const env = base === 'gather' ? 'gather*' : base === 'alignat' ? 'alignat*' : 'align*';
      return this.math(`\\begin{${env}}${columns}${tex}\\end{${env}}`, true, line);
    }

    let tex = number(body);
    if (base === 'multline') tex = tex.replace(/^([\s\S]*?)(\\tag\{[^{}]*\})?$/, '\\begin{gathered}$1\\end{gathered}$2');
    return this.math(tex, true, line);
  }

  /** Fills in references, citations and the table of contents, which may point forwards. */
  finish(html) {
    const toc = () => `<nav class="toc"><h2>${this.t.contents}</h2>${this.toc.map((h) =>
      `<a class="level${h.level}" href="#${h.id}">${h.number ? `<span class="number">${h.number}</span>` : ''}${h.title}</a>`).join('')}</nav>`;
    const notes = this.footnotes.length ? `<ol class="footnotes">${this.footnotes.join('')}</ol>` : '';
    return (html + notes)
      .replace(/\u0000toc\u0000/g, toc)
      .replace(/\u0000ref:(\w+):([^\u0000]*)\u0000/g, (_, kind, encoded) => {
        const key = decodeURIComponent(encoded);
        const value = this.labels.get(key);
        if (value === undefined) this.warn(`undefined reference: ${key}`);
        const text = escapeHtml(value ?? '??');
        return kind === 'eqref' ? `(${text})` : text;
      })
      .replace(/\u0000cite:([^:\u0000]*):([^\u0000]*)\u0000/g, (_, encoded, note) => {
        const marks = decodeURIComponent(encoded).split(',').filter(Boolean).map((key) => {
          const mark = this.bib.get(key);
          if (mark === undefined) this.warn(`undefined citation: ${key}`);
          return mark === undefined ? '?' : `<a href="#${slug(`bib-${key}`)}">${mark}</a>`;
        });
        const extra = decodeURIComponent(note);
        return `[${marks.join(', ')}${extra ? `, ${extra}` : ''}]`;
      });
  }
}

const languageOf = (source) =>
  /\\usepackage\s*(\[[^\]]*\])?\s*\{polski\}|\\usepackage\s*\[[^\]]*polish[^\]]*\]\s*\{babel\}|\\selectlanguage\s*\{polish\}|\\documentclass\s*\[[^\]]*polish/.test(source) ? 'pl' : 'en';

/**
 * Returns { html, warnings: [{message, line}] }. `files` holds further .tex files
 * by name, for \input. Throws only if the parser itself fails.
 */
export function renderLatex(source, files = {}) {
  source = source.replace(/\u0000/g, '');
  const problems = checkBalance(source);
  const extra = Object.fromEntries(Object.entries(files).map(([name, text]) => [fileKey(name), text]));
  const missing = [];
  const tree = parseSource(source, extra, (message, line) => missing.push({ message, line: line ?? null }));
  const everything = [source, ...Object.values(extra)].join('\n');
  const definitions = collectDefinitions(tree);
  const nodes = expand(tree, definitions);
  const renderer = new Renderer(languageOf(everything), katexMacros(definitions));

  const document = nodes.find((n) => n.type === 'environment' && envName(n) === 'document');
  let body = document ? document.content : nodes;
  if (document) {
    // From the preamble only metadata and declarations matter.
    const preamble = nodes.slice(0, nodes.indexOf(document));
    const wanted = new Set(['title', 'author', 'date', 'newtheorem', 'numberwithin', 'definecolor', 'affiliation', 'address', 'email', 'institute']);
    preamble.forEach((node, i) => {
      if (node.type === 'macro' && wanted.has(node.content)) renderer.node(node, preamble, i, []);
    });
  } else {
    const begin = nodes.findIndex((n, i) => n.type === 'macro' && n.content === 'begin' && printRaw(nodes[i + 1]?.content ?? []) === 'document');
    if (begin >= 0) body = nodes.slice(begin + 2);
  }
  renderer.hasChapters = body.some((n) => n.type === 'macro' && n.content === 'chapter');

  const html = renderer.finish(renderer.blocks(body));
  return { html, warnings: [...problems, ...missing, ...renderer.warnings.values()] };
}
