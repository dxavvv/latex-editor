// Builds the pdfLaTeX and XeLaTeX formats again with hyphenation for European languages. The formats that come with the
// engine only know English, and TeX accepts patterns in no other moment.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const DIST = '/texlive/texmf-dist';
const LANGUAGE_DAT = `${DIST}/texmf-var/tex/generic/config/language.dat`;
const BUNDLES = ['core', 'l3', 'babel', 'tex-generic', 'tex-latex-misc', 'tex-plain', 'tex-xelatex', 'tex-xetex', 'extra', 'extra-xetex-lang', 'fonts-lm-tfm', 'fonts-cm', 'fonts-cmextra', 'fonts-misc', 'fonts-symbols', 'graphics'];

/** The lines of language.dat that the packages of TeX Live ask for. */
export function languageTable(entries) {
  const lines = ['english hyphen.tex', '=usenglish', '=USenglish', '=american', 'dumylang dumyhyph.tex', 'nohyphenation zerohyph.tex'];
  for (const entry of entries) {
    const value = (key) => entry.match(new RegExp(`\\b${key}=(\\S*)`))?.[1];
    if (/\bdatabases=/.test(entry) && !/\bdatabases=\S*dat\b/.test(entry)) continue;
    lines.push(`${value('name')} ${value('file')}`, ...(value('synonyms')?.split(',').filter(Boolean).map((s) => `=${s}`) ?? []));
  }
  return `${lines.join('\n')}\n`;
}

async function program(target) {
  // A classic script inside a package of modules: it has to be wrapped by hand.
  const path = resolve(target, 'wasm/busytex.js');
  const create = new Function('require', '__filename', '__dirname', `${readFileSync(path, 'utf8')}\nreturn busytex;`)(require, path, resolve(target, 'wasm'));
  const wasm = readFileSync(join(target, 'wasm/busytex.wasm'));
  const output = [];
  const Module = { thisProgram: '/bin/busytex', noInitialRun: true, wasmBinary: wasm, print: (t) => output.push(t), printErr: (t) => output.push(t) };
  Module.preRun = [() => {
    const { ENV } = Module;
    Object.assign(ENV, {
      TEXMFCNF: `${DIST}/web2c`, TEXMFROOT: '/texlive', TEXMFDIST: DIST, TEXMFVAR: `${DIST}/texmf-var`, TEXMFSYSVAR: `${DIST}/texmf-var`, TEXMFAUXTREES: '', TEXMF: DIST, TEXMFDOTDIR: '.',
      TEXINPUTS: `.:${DIST}/texmf-var/tex//:${DIST}/tex/latex//:${DIST}/tex/generic//:${DIST}/tex//:`, TFMFONTS: `.:${DIST}/fonts/tfm//`, SOURCE_DATE_EPOCH: '1577836800',
    });
  }];
  const ready = await create(Module);
  return { Module: ready, output };
}

function write(FS, path, data) {
  FS.mkdirTree(posix.dirname(path));
  FS.writeFile(path, data);
}

/** `files` maps paths in the TeX tree to the contents of the hyphenation packages. */
export async function buildFormat(target, name, files, table) {
  const { Module, output } = await program(target);
  const { FS } = Module;
  const manifest = JSON.parse(readFileSync(join(target, 'bundles/file-manifest.json'), 'utf8'));
  const data = new Map(BUNDLES.map((b) => [b, readFileSync(join(target, 'bundles', `${b}.raw`))]));
  const folders = new Map();
  const add = (path, content) => {
    write(FS, path, content);
    folders.set(posix.dirname(path), [...(folders.get(posix.dirname(path)) ?? []), posix.basename(path)]);
  };
  for (const [path, { bundle, start, end }] of Object.entries(manifest)) if (data.has(bundle) && !path.includes('/latex-dev/')) add(path, data.get(bundle).subarray(start, end));
  for (const [path, content] of files) add(path, content);
  add(LANGUAGE_DAT, table);
  write(FS, `${DIST}/tex/generic/config/language.dat`, table);
  write(FS, `${DIST}/ls-R`, `% ls-R -- filename database.\n${[...folders].filter(([f]) => f.startsWith(DIST)).map(([f, names]) => `\n${f}:\n${names.join('\n')}\n`).join('')}`);
  FS.chdir('/');
  const engine = name === 'xelatex' ? 'xelatex' : 'pdflatex';
  let code;
  try { code = Module.callMain([engine, '-ini', '-etex', `-jobname=${name}`, `-progname=${engine}`, '-interaction=nonstopmode', `${DIST}/tex/latex/tex-ini-files/${name}.ini`]); } catch (error) { code = error.status ?? String(error); }
  const log = (() => { try { return FS.readFile(`/${name}.log`, { encoding: 'utf8' }); } catch { return output.join('\n'); } })();
  if (code !== 0) throw new Error(`building ${name} failed (${code}):\n${log.slice(-1500)}`);
  return { format: FS.readFile(`/${name}.fmt`), log };
}
