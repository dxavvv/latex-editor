// Real TeX in the browser: pdfTeX and XeTeX compiled to WebAssembly, with packages fetched from this site when a
// document asks for them. The engine is large, so it is loaded at the first compilation.
import { parseBibLog, parseLog } from './log.js';
import { Packages } from './packages.js';
import { parseSyncTex } from './synctex.js';

const root = new URL(`${import.meta.env?.BASE_URL ?? './'}tex/`, globalThis.location?.href ?? 'http://localhost/').href;
const TIMEOUT = 180_000;

let engine = null;
let cancel = null;
let ready = null;
let listener = () => {};
let messages = [];
let begin = 0;
let unreachable = new Set();
let bibliographyLog = '';

/** The worker of the engine with our corrections. Each has to apply, so that an update of the engine cannot lose one. */
function corrected(source) {
  const changes = [
    // XeTeX stops when the font search meets a Type 1 font it cannot name, and it would fetch 57 MB of them to find out.
    ['  <dir>/texlive/texmf-dist/fonts/type1</dir>\n', ''],
    // Fonts with accented letters come one by one, see FontLoader.
    ['    if (!fontName) return null;\n', '    if (!fontName) return null;\n    if (/^(ec|tc|la|lb|lc|rx)[a-z]{2}\\d{4}$/.test(fontName)) return fontName;\n'],
    // A font with a map entry but no file is missing too.
    ['    const patterns = [\n        /! LaTeX Error', '    const patterns = [\n        /!pdfTeX error:.*\\(file ([a-z0-9-]+\\.pfb)\\): cannot open/g,\n        /! LaTeX Error'],
    // LaTeX goes on without the description of a font and takes a wrong one. If a bundle has it, load that and run again.
    ['        // Generic PGF/TeX: "I looked', '        /No file ([\\w-]+\\.fd)\\./g,\n        // Generic PGF/TeX: "I looked'],
    ['            const missingFile = match[1];', '            const missingFile = /\\.fd$/.test(match[1]) ? match[1].toLowerCase() : match[1];\n            if (/\\.fd$/.test(missingFile) && !fontDescriptions().has(missingFile)) continue;'],
    ['function extractAllMissingFiles(', `let descriptions = null;
function fontDescriptions() {
  return descriptions ??= new Map(Object.entries(fileManifest).filter(([path]) => path.endsWith('.fd')).map(([path, { bundle }]) => [path.slice(path.lastIndexOf('/') + 1).toLowerCase(), bundle]));
}
function lacksFont(log, bundles) {
  return [...log.matchAll(/No file ([\\w-]+\\.fd)\\./g)].some(([, name]) => { const bundle = fontDescriptions().get(name.toLowerCase()); return bundle && !bundles.has(bundle); });
}
function extractAllMissingFiles(`],
    ['            if (result.exit_code === 0) {\n                try {\n                    pdfData', '            if (result.exit_code === 0 && !lacksFont(texLog, bundleDataMap)) {\n                try {\n                    pdfData'],
    // Finding the font files takes up to half a second in every pass. The result depends only on the bundles and packages.
    ['(accumulatedCtanFiles.size === 0 && packageTLVersions.size === 0)', '(packageTLVersions.size === 0)'],
    ["'|d:' + [...deferredBundles].sort().join(',')", "'|d:' + [...deferredBundles].sort().join(',') + '|c:' + [...accumulatedCtanFiles].filter(([path]) => path.startsWith('/texlive/')).map(([path, data]) => path + ':' + data.length).sort().join(',')"],
    // BibTeX and the two passes after it are needed only when citations or the .bib files have changed.
    ["if (/\\\\bibdata\\{/.test(bibliographyAux) && /\\\\bibstyle\\{/.test(bibliographyAux)) {", `const bibliographyKey = docBase + '|' + (bibliographyAux.match(/^\\\\(citation|bibdata|bibstyle).*$/gm) || []).join() + '|' + [...accumulatedCtanFiles].filter(([path]) => /\\.(bib|bst)$/i.test(path) && !path.startsWith('/texlive/')).map(([path, data]) => path + ':' + quickHash(typeof data === 'string' ? data : new TextDecoder().decode(data))).sort().join();
                    if (/\\\\bibdata\\{/.test(bibliographyAux) && /\\\\bibstyle\\{/.test(bibliographyAux) && !(firstAux['.bbl'] && self.lastBibliography === bibliographyKey + quickHash(firstAux['.bbl']))) {`],
    ["workerLog('BibTeX completed.');", "workerLog('BibTeX completed.');\n                        self.lastBibliography = bibliographyKey + quickHash(FS.readFile(docBase + '.bbl', { encoding: 'utf8' }));"],
    // BibTeX also ends with 1 or 2 if an entry is missing or faulty. The rest of the bibliography is still good.
    ['if (bib.exit_code !== 0) {', "workerLog('[BIBTEX]' + bibLog);\n                        if (bib.exit_code > 2) {"],
  ];
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error('unknown version of the engine');
    return text.replace(from, () => to);
  }, source);
}

/** Brings the fonts of the T1 encoding, for texts with accented letters. They are separate files of about 100 KB. */
class FontLoader {
  constructor(base, list) {
    this.base = base;
    this.list = list;
    this.files = new Map();
  }

  async file(name) {
    if (!this.files.has(name)) {
      const response = await fetch(`${this.base}/t1/${name}`);
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
      this.files.set(name, new Uint8Array(await response.arrayBuffer()));
    }
    return this.files.get(name);
  }

  has(font) { return Object.hasOwn(this.list, font); }

  /** The font, its encoding and the line that tells pdfTeX about them, as files of the TeX tree. */
  async load(font) {
    const [options, encoding, outline] = this.list[font];
    const tree = '/texlive/texmf-dist/fonts';
    const [enc, pfb] = await Promise.all([this.file(encoding), this.file(outline)]);
    return new Map([
      [`${tree}/enc/dvips/cm-super/${encoding}`, enc],
      [`${tree}/type1/public/cm-super/${outline}`, pfb],
      [`${tree}/map/dvips/cm-super/${font}.map`, new TextEncoder().encode(`${font} ${options} <${encoding} <${outline}\n`)],
    ]);
  }
}

const json = async (url, options) => {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
};

let release = null;
const releaseUrl = () => {
  release ??= json(`${root}current.json`, { cache: 'no-cache' }).then((current) => `${root}releases/${current.release}`).catch((error) => { release = null; throw error; });
  return release;
};

/** Names of the packages that can be fetched, for the suggestions. */
export const packageList = async () => json(`${await releaseUrl()}/packages.json`);

async function start() {
  const base = await releaseUrl();
  const fonts = new FontLoader(base, await json(`${base}/t1/fonts.json`));
  const [{ SiglumCompiler }, { default: worker }] = await Promise.all([import('@siglum/engine/compiler'), import('@siglum/engine/worker?raw')]);
  const workerUrl = URL.createObjectURL(new Blob([corrected(worker)], { type: 'text/javascript' }));
  const compiler = new SiglumCompiler({
    bundlesUrl: `${base}/bundles`,
    wasmUrl: `${base}/wasm/busytex.wasm`,
    jsUrl: `${base}/wasm/busytex.js`,
    xzwasmUrl: `${base}/xzwasm.js`,
    ctanProxyUrl: base,
    workerUrl,
    enableDocCache: false,
    maxRetries: 40,
    onLog: (message) => {
      if (message.startsWith('[BIBTEX]')) bibliographyLog = message.slice(8);
      messages.push(`${Math.round(performance.now() - begin)} ms ${message}`);
    },
    onProgress: (stage, detail) => listener(stage === 'loading' ? 'Preparing…' : detail || 'Compiling…'),
  });
  const fetcher = compiler.ctanFetcher;
  const fetchPackage = fetcher.fetchPackage.bind(fetcher);
  fetcher.fetchPackage = async (name, options) => {
    if (!fonts.has(name)) return fetchPackage(name, options);
    listener('Loading fonts…');
    const files = await fonts.load(name);
    for (const [path, data] of files) fetcher.fileCache.set(path, data);
    return { files, dependencies: [] };
  };
  const packages = new Packages(base, new Set(await packageList()));
  const remembered = (name) => { const files = packages.loaded.get(name); return files ? { files, dependencies: [] } : null; };
  fetcher.loadPackageFromCache = async (name) => remembered(name) ?? remembered(await fetcher.lookupPackageForFile(`${name}.sty`));
  fetcher.fetchTexLivePackage = async (name) => {
    let found = packages.has(name) ? name : null;
    // Most names come from a file that is missing, and some packages are called differently.
    for (const ending of ['', '.sty', '.cls', '.def', '.fd', '.tex']) found ??= await fetcher.lookupPackageForFile(name + ending).then((other) => (other && packages.has(other) ? other : null));
    if (!found) return null;
    listener(`Loading the package ${found}…`);
    try {
      const files = await packages.load(found);
      for (const [path, data] of files) { fetcher.fileCache.set(path, data); fetcher.mountedFiles.add(path); }
      for (const known of [name, found]) fetcher.loadedPackages.add(known);
      return { files, dependencies: [] };
    } catch {
      unreachable.add(found);
      return null;
    }
  };
  const { depends, bundled } = await json(`${base}/depends.json`);
  Object.assign(compiler, { fonts, packages, depends, bundled: new Set(bundled) });
  await compiler.init();
  ready = compiler;
  return compiler;
}

/** pdfLaTeX, unless the document asks for fonts of the system, which only XeLaTeX can load. */
export function chooseEngine(project) {
  if (project.engine !== 'auto') return project.engine;
  const source = project.files[project.main] ?? '';
  const magic = source.match(/^%\s*!\s*TEX\s+(?:TS-)?program\s*=\s*(\w+)/im)?.[1].toLowerCase();
  if (magic === 'xelatex' || magic === 'pdflatex') return magic;
  const texts = Object.entries(project.files).filter(([path, text]) => typeof text === 'string' && /\.(tex|sty|cls)$/i.test(path)).map(([, text]) => text.replace(/(^|[^\\])%.*/g, '$1'));
  return texts.some((text) => /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(fontspec|unicode-math|polyglossia|xeCJK|mathspec)\b/.test(text)) ? 'xelatex' : 'pdflatex';
}

/** Fonts that a text in the T1 encoding will most likely need. Each one missing later costs another run. */
function likelyFonts(project) {
  const texts = Object.entries(project.files).filter(([path, text]) => typeof text === 'string' && /\.(tex|sty|cls)$/i.test(path)).map(([, text]) => text).join('\n');
  if (!/\[[^\]]*\bT1\b[^\]]*\]\s*\{fontenc\}/.test(texts)) return [];
  // Other typefaces bring their own fonts.
  if (/\{[^}]*\b(lmodern|times|mathptmx|newtx\w*|newpx\w*|tgtermes|tgpagella|tgschola|palatino|mathpazo|charter|XCharter|libertin\w*|kpfonts|fourier|utopia|helvet|ebgaramond|cochineal|garamondx|stix2?|bookman|noto|roboto|sourcesanspro)\b[^}]*\}/.test(texts)) return [];
  const size = texts.match(/\\documentclass\s*\[[^\]]*\b(1[012])pt\b/)?.[1] ?? '10';
  const [text, section, sub, title] = { 10: ['1000', '1440', '1200', '1728'], 11: ['1095', '1440', '1200', '1728'], 12: ['1200', '1728', '1440', '2074'] }[size];
  return [`ecrm${text}`, `ecti${text}`, `ecbx${text}`, `ecbx${section}`, ...(/\\subsection/.test(texts) ? [`ecbx${sub}`] : []), ...(/\\maketitle/.test(texts) ? [`ecrm${title}`, 'ecrm1200'] : []), ...(/\\texttt|verb/.test(texts) ? [`ectt${text}`] : []), ...(/\\item|itemize/.test(texts) ? [`tcrm${text}`] : []), ...(/\\footnote/.test(texts) ? [size === '12' ? 'ecrm1000' : size === '11' ? 'ecrm0900' : 'ecrm0800'] : [])];
}

/** Packages that the engine cannot foresee: babel reads a file for every language it is asked for. */
async function fetchAhead(compiler, project, used) {
  if (used === 'pdflatex') {
    // Without a font the run goes on to ask for it, so a failure here is not the end.
    await Promise.allSettled([...new Set(likelyFonts(project))].filter((font) => compiler.fonts.has(font)).map((font) => compiler.ctanFetcher.fetchPackage(font)));
  }
  const wanted = [];
  const texts = Object.entries(project.files).filter(([path, text]) => typeof text === 'string' && /\.(tex|sty|cls)$/i.test(path)).map(([, text]) => text.replace(/(^|[^\\])%.*/g, '$1'));
  for (const text of texts) {
    for (const [, command, list] of text.matchAll(/\\(documentclass|LoadClass|usepackage|RequirePackage|use(?:|inner|outer|font|color)theme)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) {
      for (const part of list.split(',')) {
        const file = /class/i.test(command) ? `${part.trim()}.cls` : /theme/.test(command) ? `beamer${command.slice(3)}${part.trim()}.sty` : `${part.trim()}.sty`;
        if (Object.hasOwn(project.files, file)) continue;
        // tikz belongs to pgf, for example. What the package loads in turn comes with it.
        const found = await compiler.ctanFetcher.lookupPackageForFile(file);
        if (found && compiler.packages.has(found) && !compiler.bundled.has(found)) wanted.push(found, ...(compiler.depends[found] ?? []));
      }
    }
    if (!/\{(babel|polyglossia)\}/.test(text)) continue;
    const options = [...text.matchAll(/\\(?:documentclass|usepackage)\s*\[([^\]]*)\]|\\(?:babelprovide|setmainlanguage|setotherlanguages?)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)].flatMap((m) => (m[1] ?? m[2]).split(','));
    for (const option of options) {
      const name = option.replace(/%.*/g, '').replace(/^\s*(main\s*=)?\s*|\s+$/g, '').split('.')[0];
      const found = /^[a-zA-Z]{3,}$/.test(name) && await compiler.ctanFetcher.lookupPackageForFile(`${name}.ldf`);
      if (found) wanted.push(found);
    }
  }
  if (wanted.length) await compiler.ctanFetcher.batchFetchPackages([...new Set(wanted)]);
}

/** Ends the run. The engine loads again from the browser's cache with the next one. */
export function stopCompiler() {
  cancel?.(Object.assign(new Error('Stopped.'), { cancelled: true }));
  // An engine that is still starting does nothing yet and can serve the next run.
  if (!ready) return;
  const stopped = ready;
  ready = null;
  engine = null;
  stopped.worker?.terminate();
  Object.assign(stopped, { worker: null, workerReady: false });
  // What is left of the old run must not start a worker again: there can be only one, and it belongs to the next run.
  stopped._initWorker = () => new Promise(() => {});
}

/** Runs TeX as often as references and the bibliography need. */
export async function compile(project, onProgress) {
  listener = onProgress;
  messages = [];
  begin = performance.now();
  unreachable = new Set();
  const used = chooseEngine(project);
  const files = Object.keys(project.files);
  if (!engine) {
    onProgress('Loading the TeX engine (the first time about 20 MB)…');
    engine = start().catch((error) => { engine = null; throw new Error(`The TeX engine did not start: ${error.message}`); });
  }
  const running = engine;
  let timer;
  let over = false;
  const limit = new Promise((_, reject) => {
    cancel = (error) => { over = true; reject(error); };
    timer = setTimeout(() => reject(new Error(`Compilation took more than ${TIMEOUT / 60_000} minutes and was stopped.`)), TIMEOUT);
  });
  const work = async () => {
    const compiler = await running;
    if (!over) await fetchAhead(compiler, project, used);
    if (over) return null;
    const { [project.main]: source, ...others } = project.files;
    return compiler.compile(source, { engine: used, mainFile: project.main, additionalFiles: others, useCache: false });
  };
  let result;
  try {
    result = await Promise.race([work(), limit]);
  } catch (error) {
    // The worker may be stuck in an endless loop of TeX.
    cancel = null;
    stopCompiler();
    throw /timeout/i.test(error.message) ? new Error('Compilation took too long and was stopped. Look for an endless loop.') : error;
  } finally { clearTimeout(timer); cancel = null; }
  const log = result.log ?? '';
  const problems = parseLog(log, files, project.main);
  // BibTeX runs only when something has changed, but what it said still holds.
  if (/\\bibdata|\.bbl/.test(log)) problems.push(...parseBibLog(bibliographyLog, files, project.main));
  if (!result.success && !problems.some((p) => p.severity === 'error')) {
    const at = result.error?.match(/^(.+?):(\d+): ([\s\S]*)/);
    const named = at && files.find((f) => at[1].replace(/^\//, '').endsWith(f));
    problems.unshift(...parseLog(`! ${at ? at[3] : result.error ?? 'Compilation failed.'}`, files, project.main).map((p) => ({ ...p, file: named ?? p.file, line: at ? Number(at[2]) : p.line })));
  }
  if (unreachable.size) problems.unshift({ severity: result.success ? 'warning' : 'error', message: `Could not load ${[...unreachable].join(', ')}.`, file: project.main, line: null, hint: 'Check the connection and compile again.' });
  return {
    success: result.success, pdf: result.success ? result.pdf : null, log, problems, engine: used, messages,
    pages: result.syncTexData ? parseSyncTex(result.syncTexData, files) : null, time: performance.now() - begin,
  };
}
