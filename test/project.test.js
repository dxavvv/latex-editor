import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPath, fromBytes, guessMain, tree, unzip, zip } from '../src/project/files.js';
import { analyse, countWords, documentOutline, parseBib } from '../src/project/outline.js';
import { fromLink, toLink } from '../src/project/share.js';
import { strToU8, zipSync } from 'fflate';

test('paths are cleaned and dangerous ones refused', () => {
  assert.equal(cleanPath('./a\\b//c.tex'), 'a/b/c.tex');
  for (const bad of ['', '..', '../x.tex', 'a/../../x', 'a%b.tex', 'x{y}.tex', 'a\u0000b']) assert.equal(cleanPath(bad), null, bad);
});

test('the main file is the one with \\documentclass', () => {
  assert.equal(guessMain({ 'a.tex': 'text', 'main.tex': '\\documentclass{article}', 'sub/main.tex': '\\documentclass{article}' }), 'main.tex');
  assert.equal(guessMain({ 'a.tex': '% \\documentclass{x}', 'b.tex': ' \\documentclass{book}' }), 'b.tex');
  assert.equal(guessMain({ 'x.png': new Uint8Array() }), null);
});

test('a zip comes back as it was, and a folder around everything is removed', () => {
  const files = { 'main.tex': 'Zażółć', 'img/a.png': new Uint8Array([1, 2, 255]) };
  assert.deepEqual(unzip(zip(files)), files);
  const nested = zipSync({ 'paper/main.tex': strToU8('a\r\nb'), 'paper/main.aux': strToU8('x'), '__MACOSX/paper/._main.tex': strToU8('x') });
  assert.deepEqual(unzip(nested), { 'main.tex': 'a\nb' });
  assert.deepEqual(unzip(zipSync({ '../evil.tex': strToU8('x'), 'ok.tex': strToU8('y') })), { 'ok.tex': 'y' });
});

test('old Polish files in Windows-1250 are read', () => assert.equal(fromBytes('a.tex', new Uint8Array([0xb9, 0xea])), 'ąę'));

test('the tree lists folders first', () => {
  assert.deepEqual(tree(['b.tex', 'z/a.tex', 'a.tex']).map((n) => n.name), ['z', 'a.tex', 'b.tex']);
});

test('headings follow \\input and ignore comments', () => {
  const files = { 'main.tex': '\\section{One}\n\\input{ch/two}\n%\\section{No}\n\\section{Three $x^2$}', 'ch/two.tex': '\\section[Short]{Two \\emph{words}}' };
  assert.deepEqual(documentOutline(files, 'main.tex', analyse(files)).map((h) => [h.title, h.file, h.line]), [['One', 'main.tex', 1], ['Two words', 'ch/two.tex', 1], ['Three x^2', 'main.tex', 4]]);
});

test('a file that includes itself does not hang the outline', () => {
  const files = { 'main.tex': '\\section{A}\\input{main}' };
  assert.equal(documentOutline(files, 'main.tex', analyse(files)).length, 1);
});

test('labels, citations, commands and environments are found', () => {
  const index = analyse({
    'main.tex': '\\newcommand{\\abs}[1]{\\left|#1\\right|}\n\\DeclareMathOperator{\\lcm}{lcm}\n\\newtheorem{thm}{Theorem}\n\\label{eq:a}\n\\begin{verbatim}\n\\label{no}\n\\end{verbatim}\n% TODO: check',
    'r.bib': '@book{knuth84, title = {The {\\TeX}book}, author="Knuth, D.", year=1984}\n@comment{x, y}',
  });
  assert.deepEqual(index.labels.map((l) => l.key), ['eq:a']);
  assert.deepEqual(index.commands.map((c) => [c.name, c.args, c.body]), [['abs', 1, '\\left|#1\\right|'], ['lcm', 0, '\\operatorname{lcm}']]);
  assert.deepEqual(index.environments.map((e) => e.name), ['thm']);
  assert.deepEqual(index.cites.map((c) => [c.key, c.author, c.year]), [['knuth84', 'Knuth, D.', '1984']]);
  assert.equal(index.todos[0].text, 'check');
});

test('an unfinished .bib entry does not stop the index', () => assert.equal(parseBib('@book{a, title = {never closed', 'r.bib').length, 1));

test('words are counted without commands and formulas', () => {
  assert.equal(countWords('\\begin{document}One \\textbf{two} three $x+y$ \\cite{four} don’t.% five\n\\end{document}'), 4);
});

test('a project survives a link, and broken links are refused', () => {
  const project = { name: 'Praca', main: 'main.tex', engine: 'xelatex', files: { 'main.tex': 'Zażółć '.repeat(50), 'a.png': new Uint8Array(3) } };
  const { link, left } = toLink(project, 'https://example.org/e/#old');
  assert.equal(left, 1);
  assert.ok(link.startsWith('https://example.org/e/#project='));
  assert.deepEqual(fromLink(new URL(link).hash), { name: 'Praca', main: 'main.tex', engine: 'xelatex', files: { 'main.tex': project.files['main.tex'] } });
  for (const bad of ['', '#project=', '#project=abc', '#project=!!', new URL(link).hash.slice(0, -9)]) assert.equal(fromLink(bad), null);
});
