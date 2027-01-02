import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from '../src/tex/hash.js';
import { parseBibLog, parseLog } from '../src/tex/log.js';
import { parseSyncTex, toPage, toSource } from '../src/tex/synctex.js';
import { treePath, untar } from '../src/tex/archive.js';
import { tableSource } from '../src/project/table.js';

test('errors carry file, line and the command', () => {
  const log = '(/main.tex (/ch/one.tex\n/ch/one.tex:12: Undefined control sequence.\nl.12 Some text \\foo\n                   bar\n';
  const [error] = parseLog(log, ['main.tex', 'ch/one.tex'], 'main.tex');
  assert.deepEqual([error.severity, error.file, error.line, error.message], ['error', 'ch/one.tex', 12, 'Undefined control sequence: \\foo']);
  assert.match(error.hint, /does not know/);
});

test('warnings belong to the file being read', () => {
  const log = '(/main.tex (/ch/one.tex)\nLaTeX Warning: Reference `a\' on page 1 undefined on input line 7.\n\n(/ch/one.tex\nOverfull \\hbox (12.3pt too wide) in paragraph at lines 3--4\n[]\n)\nOverfull \\hbox (0.5pt too wide) in paragraph at lines 9--9\n';
  const problems = parseLog(log, ['main.tex', 'ch/one.tex'], 'main.tex');
  assert.deepEqual(problems.map((p) => [p.severity, p.file, p.line]), [['warning', 'main.tex', 7], ['box', 'ch/one.tex', 3]]);
});

test('an empty document and missing shell programs are explained or passed over', () => {
  assert.match(parseLog('No pages of output.\n\n! No such file or directory', ['m.tex'], 'm.tex')[0].message, /empty/);
  assert.deepEqual(parseLog('Package epstopdf Warning: Shell escape feature is not enabled.\n', ['m.tex'], 'm.tex'), []);
});

test('BibTeX faults point into the .bib file', () => {
  const log = "I was expecting a `,' or a `}'---line 17 of file references.bib\n : @book{b, author={A} \nWarning--I didn't find a database entry for \"x\"\nWarning--empty year in b\n";
  assert.deepEqual(parseBibLog(log, ['main.tex', 'bib/references.bib'], 'main.tex').map((p) => [p.severity, p.file, p.line]), [['error', 'bib/references.bib', 17], ['warning', 'main.tex', null]]);
});

test('SyncTeX finds the page of a line and the line of a place', () => {
  const pt = 65782;
  const text = ['SyncTeX Version:1', 'Input:1:/./main.tex', 'Input:2:/texlive/article.cls', 'Magnification:1000', 'Unit:1', 'X Offset:0', 'Y Offset:0', 'Content:', '{1',
    `(1,5:${100 * pt},${200 * pt}:${300 * pt},${8 * pt},${2 * pt}`, `x1,5:${120 * pt},${200 * pt}`, `(1,9:${100 * pt},${240 * pt}:${300 * pt},${8 * pt},${2 * pt}`, `g1,9:${100 * pt},${220 * pt}`, ')', '}1'].join('\n');
  const pages = parseSyncTex(text, ['main.tex']);
  const place = toPage(pages, 'main.tex', 9);
  assert.equal(place.page, 1);
  // The space above the paragraph has the same line, but nothing to see.
  assert.ok(Math.abs(place.y - 232) < 1 && Math.abs(place.width - 300) < 1, JSON.stringify(place));
  assert.equal(toPage(pages, 'main.tex', 6).page, 1);
  assert.equal(toPage(pages, 'other.tex', 6), null);
  assert.deepEqual(toSource(pages, 1, 150, 237), { file: 'main.tex', line: 9 });
  assert.equal(toSource(pages, 2, 1, 1), null);
});

test('tar archives are read, with long names', () => {
  const entry = (name, body, type = '0') => {
    const head = Buffer.alloc(512);
    head.write(name, 0);
    head.write(body.length.toString(8).padStart(11, '0'), 124);
    head.write(type, 156);
    return Buffer.concat([head, Buffer.from(body), Buffer.alloc((512 - (body.length % 512)) % 512)]);
  };
  const long = `tex/${'x'.repeat(120)}.sty`;
  const files = untar(new Uint8Array(Buffer.concat([entry('tex/a.sty', 'one'), entry('././@LongLink', `${long}\0`, 'L'), entry('tex/short', 'two'), Buffer.alloc(1024)])));
  assert.deepEqual([...files].map(([name, body]) => [name, Buffer.from(body).toString()]), [['tex/a.sty', 'one'], [long, 'two']]);
  assert.equal(treePath('texmf-dist/tex/a.sty'), '/texlive/texmf-dist/tex/a.sty');
  assert.equal(treePath('texmf-dist/doc/a.pdf'), null);
});

test('cells from a spreadsheet become a table', () => {
  const source = tableSource({ text: 'Name\tShare\nA & B\t5%\n', lines: 'booktabs' });
  assert.match(source, /\\toprule\n {4}Name & Share \\\\\n {4}\\midrule\n {4}A \\& B & 5\\% \\\\\n {4}\\bottomrule/);
  assert.match(tableSource({ text: '', rows: 2, columns: 2, lines: 'grid' }), /\{\|l\|l\|\}/);
});

test('the hash tells texts apart', () => assert.equal(new Set(Array.from({ length: 2000 }, (_, i) => hash(`\\section{${i}}`).toString())).size, 2000));
