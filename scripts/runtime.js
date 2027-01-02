// Puts the TeX system into public/tex: pdfTeX and XeTeX as WebAssembly (the Siglum project) and about three thousand
// packages from TeX Live. Everything is checked against published checksums; files that are already there are kept.
//
// usage: node scripts/runtime.js [--rate=<KB/s>]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildFormat, languageTable } from './formats.js';

const RELEASE = 'https://github.com/SiglumProject/siglum/releases/download/v0.2.2';
const ARCHIVE = 'siglum-runtime-v0.2.2.tar.gz';
const ARCHIVE_SHA256 = '7d09309610344e7b89570aa22192505b4064bc3bc629e5a9c3a7952d919224b6';
const MIRROR = process.env.CTAN_MIRROR ?? 'https://ftp.gwdg.de/pub/ctan';
const TEXLIVE = `${MIRROR}/systems/texlive/tlnet`;
const COLLECTIONS = [
  'latexrecommended', 'latexextra', 'pictures', 'mathscience', 'bibtexextra', 'publishers', 'fontsrecommended', 'plaingeneric',
  'humanities', 'langpolish', 'langgerman', 'langfrench', 'langenglish', 'langeuropean', 'langspanish', 'langitalian', 'langportuguese', 'langczechslovak',
];
// Large sets of fonts and pictures that few documents use are left out, and so is what the engine already brings.
const LARGEST = 1_500_000;
const ALWAYS = new Set(['glyphlist', 'tex-gyre', 'pax', 'amsfonts', 'pl', 'tipa']);
const NEVER = new Set(['cm-super', 'lm']);
// Parts of the engine archive for LuaTeX and other programs that the editor does not run.
const UNUSED = /^(tex-lualatex|fmt-lualatex|tex-optex|tex-context|normalized|worker\.js)/;

// Small bundles that nearly every document needs, loaded at once. Found out one by one, each would cost another run.
const USUAL = ['l3', 'amsmath', 'graphics', 'hyperref', 'utils', 'fonts-symbols', 'fonts-cmextra', 'fonts-euler', 'tex-generic', 'tex-latex-misc'];

// XeTeX asks the ICU library for the converter "macintosh" and gives up without it, and this build of ICU has no tables.
// ISO 8859-1 is built in; the names concerned, in the Mac encoding, are ASCII in practice.
const PATCH = { file: 'wasm/busytex.wasm', from: 'Iorsh\0macintosh\0Macintosh\0', to: 'Iorsh\0iso88591\0\0Macintosh\0' };

const target = 'public/tex';
const cache = '.runtime';
const rate = Number(process.argv.find((a) => a.startsWith('--rate='))?.slice(7) ?? 0);

async function download(url, path, algorithm, expected) {
  const response = await fetch(url, { headers: { 'User-Agent': 'latex-editor-setup' } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const file = createWriteStream(`${path}.part`);
  const hash = createHash(algorithm);
  const start = Date.now();
  let size = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    if (!file.write(chunk)) await once(file, 'drain');
    size += chunk.length;
    const ahead = rate ? start + size / (rate * 1.024) - Date.now() : 0;
    if (ahead > 0) await new Promise((resolve) => setTimeout(resolve, ahead));
  }
  file.end();
  await once(file, 'finish');
  const sum = hash.digest('hex');
  if (expected && sum !== expected) {
    rmSync(`${path}.part`);
    throw new Error(`${url}: wrong checksum`);
  }
  renameSync(`${path}.part`, path);
}

async function checksum(path, algorithm) {
  const hash = createHash(algorithm);
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

function tar(...args) {
  const program = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  const result = spawnSync(program, args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 30 });
  if (result.status !== 0) throw new Error(`tar ${args.join(' ')} failed`);
  return result.stdout;
}

/** The engine. Its archive lists the checksum of every file. Returns a folder with the files we use, adapted. */
async function engine() {
  const archive = join(cache, ARCHIVE);
  if (!existsSync(archive)) {
    console.log('Downloading the TeX engine (207 MB)…');
    await download(`${RELEASE}/${ARCHIVE}`, archive, 'sha256', ARCHIVE_SHA256);
  } else if (await checksum(archive, 'sha256') !== ARCHIVE_SHA256) throw new Error(`${archive} is damaged: delete it and try again`);
  const unpacked = join(cache, 'engine');
  rmSync(unpacked, { recursive: true, force: true });
  mkdirSync(unpacked, { recursive: true });
  tar('-xzf', archive, '-C', unpacked);
  const { files, releaseId } = JSON.parse(readFileSync(join(unpacked, 'runtime.json'), 'utf8'));
  const ready = join(cache, 'ready');
  rmSync(ready, { recursive: true, force: true });
  for (const [name, { sha256 }] of Object.entries(files)) {
    if (UNUSED.test(name)) continue;
    const from = join(unpacked, name);
    if (!existsSync(from) || await checksum(from, 'sha256') !== sha256) throw new Error(`${name} is missing or damaged`);
    const to = join(ready, name.startsWith('wasm/') || name === 'xzwasm.js' ? name : `bundles/${name}`);
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
  }
  rmSync(unpacked, { recursive: true, force: true });

  const program = readFileSync(join(ready, PATCH.file));
  const at = program.indexOf(PATCH.from, 0, 'latin1');
  if (at < 0 || program.indexOf(PATCH.from, at + 1, 'latin1') >= 0) throw new Error('the correction of XeTeX does not fit this engine');
  program.write(PATCH.to, at, 'latin1');
  writeFileSync(join(ready, PATCH.file), program);
  return { ready, releaseId };
}

const readJson = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));

/** New formats in place of those of the engine. */
async function formats(ready, known) {
  const files = new Map();
  const entries = [];
  const folder = join(cache, 'hyphenation');
  mkdirSync(folder, { recursive: true });
  for (const { name, containerchecksum, hyphens } of known.values()) {
    if (!/^hyphen-[a-z]+$|^(ruhyphen|ukrhyph)$/.test(name)) continue;
    const archive = join(folder, `${name}.tar.xz`);
    if (!existsSync(archive)) await download(`${TEXLIVE}/archive/${name}.tar.xz`, archive, 'sha512', containerchecksum);
    for (const path of tar('-tf', archive).toString().split(/\r?\n/)) {
      const inTree = path.match(/^(?:texmf-dist\/)?(tex\/.*[^/])$/)?.[1];
      if (inTree) files.set(`/texlive/texmf-dist/${inTree}`, tar('-xOf', archive, path));
    }
    entries.push(...hyphens);
  }
  const table = languageTable(entries);
  const manifest = readJson(ready, 'bundles/file-manifest.json');
  for (const name of ['pdflatex', 'xelatex']) {
    const { format, log } = await buildFormat(ready, name, files, table);
    const path = Object.keys(manifest).find((p) => p.endsWith(`/${name}.fmt`));
    Object.assign(manifest[path], { start: 0, end: format.length });
    const meta = readJson(ready, `bundles/fmt-${name}.meta.json`);
    Object.assign(meta.files[0], { start: 0, end: format.length });
    meta.totalSize = format.length;
    writeFileSync(join(ready, `bundles/fmt-${name}.meta.json`), JSON.stringify(meta));
    writeFileSync(join(ready, `bundles/fmt-${name}.data.gz`), gzipSync(format, { level: 9 }));
    console.log(`Built ${name}: hyphenation for ${log.match(/^ *\d+ for language \d+/gm)?.length ?? 0} languages.`);
  }
  writeFileSync(join(ready, 'bundles/file-manifest.json'), JSON.stringify(manifest));
}

/** The CM-Super fonts one by one. As one bundle of 57 MB they would be loaded for every text with accents. */
function accentedFonts(ready) {
  const manifest = readJson(ready, 'bundles/file-manifest.json');
  const raw = new Map();
  const read = ({ bundle, start, end }) => {
    if (!raw.has(bundle)) raw.set(bundle, readFileSync(join(ready, 'bundles', `${bundle}.raw`)));
    return raw.get(bundle).subarray(start, end);
  };
  mkdirSync(join(ready, 't1'));
  const fonts = {};
  for (const [path, entry] of Object.entries(manifest)) {
    if (/\/cm-super-(t1|ts1|t2a|t2b|t2c|x2)\.map$/.test(path)) {
      for (const [, font, rest, encoding, file] of read(entry).toString('latin1').matchAll(/^(\w+) (.*?)<(\S+\.enc) <(\w+\.pfb)\s*$/gm)) fonts[font] = [rest.trim(), encoding, file];
    }
    if (entry.bundle !== 'cm-super') continue;
    writeFileSync(join(ready, 't1', basename(path)), read(entry));
    delete manifest[path];
  }
  const known = new Set(readdirSync(join(ready, 't1')));
  for (const [font, [, encoding, file]] of Object.entries(fonts)) if (!known.has(encoding) || !known.has(file)) delete fonts[font];
  if (Object.keys(fonts).length < 1000) throw new Error('the CM-Super fonts were not found');
  writeFileSync(join(ready, 't1/fonts.json'), JSON.stringify(fonts));
  writeFileSync(join(ready, 'bundles/file-manifest.json'), JSON.stringify(manifest));

  const bundles = readJson(ready, 'bundles/bundles.json');
  bundles.deferred = [];
  delete bundles.bundles['cm-super'];
  for (const [name, bundle] of Object.entries(bundles.packages)) if (bundle === 'cm-super') delete bundles.packages[name];
  // The Type 1 fonts of Latin Modern come when a document asks for them.
  bundles.engines.pdflatex.required = bundles.engines.pdflatex.required.filter((b) => b !== 'fonts-lm-type1');
  for (const engine of ['pdflatex', 'xelatex']) bundles.engines[engine].required = [...new Set([...bundles.engines[engine].required, ...USUAL])];
  writeFileSync(join(ready, 'bundles/bundles.json'), JSON.stringify(bundles));
  writeFileSync(join(ready, 'bundles/bundle-deps.json'), JSON.stringify({ engines: {}, bundles: {} }));
  writeFileSync(join(ready, 'bundles/package-map.json'), '{}');
  // Uncompressed bundles serve requests for single files, which are not made any more.
  for (const name of readdirSync(join(ready, 'bundles'))) if (name.endsWith('.raw') || name.startsWith('cm-super')) rmSync(join(ready, 'bundles', name));
}

/** For each package, the others it loads in the end, and which of them the bundles contain. */
function dependencies(known, names, manifest) {
  const bundled = new Set(Object.keys(manifest).map((path) => path.match(/\/tex\/\w+\/([^/]+)\//)?.[1]));
  // The kernel is in a folder with another name.
  bundled.add('latex');
  const ours = new Set(names);
  const out = {};
  for (const name of names) {
    const found = new Set();
    const visit = (other) => { for (const next of known.get(other)?.depends ?? []) if (ours.has(next) && !bundled.has(next) && next !== name && !found.has(next)) { found.add(next); visit(next); } };
    visit(name);
    if (found.size) out[name] = [...found];
  }
  return { depends: out, bundled: names.filter((name) => bundled.has(name)) };
}

/** The index of TeX Live as a map from package name to its entry. */
function readIndex(text) {
  const packages = new Map();
  for (const block of text.split('\n\n')) {
    const entry = { depends: [], hyphens: [] };
    for (const line of block.split('\n')) {
      const [key, value] = [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)];
      if (line.startsWith('execute AddHyphen')) entry.hyphens.push(line.slice(17).replace(/\s+/g, ' '));
      else if (key === 'depend') entry.depends.push(value);
      else if (['name', 'category', 'containersize', 'containerchecksum', 'revision'].includes(key)) entry[key] = value;
    }
    if (entry.name) packages.set(entry.name, entry);
  }
  return packages;
}

async function texLive() {
  const index = join(cache, 'texlive.tlpdb');
  if (!existsSync(index)) {
    const sum = await (await fetch(`${TEXLIVE}/tlpkg/texlive.tlpdb.sha512`)).text();
    await download(`${TEXLIVE}/tlpkg/texlive.tlpdb`, index, 'sha512', sum.trim().split(/\s+/)[0]);
  }
  return readIndex(readFileSync(index, 'utf8'));
}

async function packages(known) {
  const wanted = new Set();
  const visit = (name) => {
    const entry = known.get(name);
    if (!entry || wanted.has(name) || name.includes('.ARCH') || entry.category === 'Scheme') return;
    wanted.add(name);
    entry.depends.forEach(visit);
  };
  COLLECTIONS.forEach((name) => visit(`collection-${name}`));
  visit('glyphlist');
  const list = [...wanted].map((name) => known.get(name)).filter((p) => p.category === 'Package' && Number(p.containersize) > 400
    && !NEVER.has(p.name) && (ALWAYS.has(p.name) || Number(p.containersize) <= LARGEST));
  const folder = join(cache, 'packages');
  mkdirSync(folder, { recursive: true });
  const missing = list.filter((p) => !existsSync(join(folder, p.name)));
  const total = list.reduce((sum, p) => sum + Number(p.containersize), 0);
  console.log(`${list.length} packages, ${Math.round(total / 1e6)} MB; ${missing.length} to download.`);
  let done = 0;
  for (const { name, containerchecksum } of missing) {
    for (let attempt = 1; ; attempt++) {
      try {
        await download(`${TEXLIVE}/archive/${name}.tar.xz`, join(folder, name), 'sha512', containerchecksum);
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
      }
    }
    if (++done % 200 === 0) console.log(`${done} of ${missing.length}`);
  }
  return list.map((p) => p.name).sort();
}

mkdirSync(cache, { recursive: true });
const known = await texLive();
const names = await packages(known);
const { ready, releaseId } = await engine();
await formats(ready, known);
accentedFonts(ready);

// The folder is named after its contents, so browsers can keep what they have loaded and never mix two releases.
const hash = createHash('sha256').update(releaseId).update(JSON.stringify(names.map((n) => known.get(n).containerchecksum)));
for (const name of ['bundles/fmt-pdflatex.data.gz', 'bundles/fmt-xelatex.data.gz', 'bundles/bundles.json', 't1/fonts.json', PATCH.file]) hash.update(readFileSync(join(ready, name)));
const release = `tl2026-${hash.digest('hex').slice(0, 16)}`;
mkdirSync(join(ready, 'api/texlive'), { recursive: true });
for (const name of names) copyFileSync(join(cache, 'packages', name), join(ready, 'api/texlive', name));
writeFileSync(join(ready, 'PACKAGES.txt'), `The packages in api/texlive come unchanged from TeX Live 2026, which contains free software only. The licence,\nthe documentation and the sources of each are at https://ctan.org/pkg/<name>.\n\nname\trevision in TeX Live\n${names.map((name) => `${name}\t${known.get(name).revision}`).join('\n')}\n`);
writeFileSync(join(ready, 'packages.json'), JSON.stringify(names));
writeFileSync(join(ready, 'depends.json'), JSON.stringify(dependencies(known, names, readJson(ready, 'bundles/file-manifest.json'))));
rmSync(target, { recursive: true, force: true });
mkdirSync(join(target, 'releases'), { recursive: true });
renameSync(ready, join(target, 'releases', release));
writeFileSync(join(target, 'current.json'), JSON.stringify({ release }));
console.log(`The TeX system is ready: ${release}.`);
