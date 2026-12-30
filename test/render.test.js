import test from 'node:test';
import assert from 'node:assert/strict';
import { renderLatex } from '../src/latex/render.js';
import { checkBalance } from '../src/latex/check.js';
import { columnSpec, enumLabel } from '../src/latex/tables.js';
import { english, polish } from '../src/examples.js';

const doc = (body, preamble = '') => `\\documentclass{article}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;
const html = (body, preamble) => renderLatex(doc(body, preamble)).html;
const messages = (result) => result.warnings.map((w) => w.message);

test('both examples render without a single warning', () => {
  for (const source of [english, polish]) {
    const result = renderLatex(source);
    assert.deepEqual(result.warnings, []);
    assert.doesNotMatch(result.html, /math-error|\?\?|\u0000/);
  }
});

test('headings, theorems and equations are numbered and referenced', () => {
  const out = html(
    'See \\ref{t}, \\eqref{e}, Section~\\ref{s}.\\section{One}\\label{s}\\begin{theorem}\\label{t}A\\end{theorem}\\begin{equation}x\\label{e}\\end{equation}\\section{Two}\\begin{theorem}B\\end{theorem}',
    '\\newtheorem{theorem}{Theorem}[section]',
  );
  assert.match(out, /See 1\.1, \(1\), Section\u00a01\./);
  assert.match(out, /Theorem 1\.1\./);
  assert.match(out, /Theorem 2\.1\./);
});

test('user macros work in text and in math, with arguments and defaults', () => {
  const result = renderLatex(doc(
    '\\hello{Ada} $\\N_0$ $\\norm{x}^2$ $\\pair{b}$ $\\pair[z]{b}$ $\\floorx*{x} + \\floorx{y}$ $\\odd(G)$',
    '\\newcommand{\\hello}[1]{Hello, #1!}\\newcommand{\\N}{\\mathbb{N}}\\newcommand{\\norm}[1]{\\left\\|#1\\right\\|}\n\\newcommand{\\pair}[2][a]{(#1,#2)}\\DeclarePairedDelimiter{\\floorx}{\\lfloor}{\\rfloor}\\DeclareMathOperator{\\odd}{odd}',
  ));
  assert.deepEqual(result.warnings, []);
  assert.match(result.html, /Hello, Ada!/);
});

test('math keeps its source: \\frac d2 and a command before a letter', () => {
  const result = renderLatex(doc('$\\frac d2$ \\[ \\lvert x\\rvert t \\]'));
  assert.deepEqual(result.warnings, []);
});

test('align rows are numbered one by one and matrices are not split', () => {
  const out = html('\\begin{align} a &= \\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix} \\\\ b &= 3 \\nonumber \\\\ c &= 4 \\label{c} \\end{align} \\eqref{c}');
  assert.match(out, /\(2\)<\/p>/);
});

test('\\input reads another opened file, and says when it is missing', () => {
  const main = doc('\\input{chapter}', '\\input{macros}');
  const found = renderLatex(main, { 'macros.tex': '\\newcommand{\\R}{\\mathbb{R}}', 'chapter.tex': 'From a file: $\\R$.' });
  assert.deepEqual(found.warnings, []);
  assert.match(found.html, /From a file/);
  assert.equal(renderLatex(main).warnings.length, 2);
});

test('unknown commands warn but keep their text', () => {
  const result = renderLatex(doc('\\foo{kept} and\n\\begin{bar}inside\\end{bar}'));
  assert.match(result.html, /kept/);
  assert.match(result.html, /inside/);
  assert.deepEqual(messages(result), ['unknown command \\foo', 'unknown environment bar']);
});

test('unbalanced input is reported with its line', () => {
  assert.deepEqual(checkBalance('a\n{b'), [{ message: 'unclosed {', line: 2 }]);
  assert.deepEqual(checkBalance('a $x\n\nb'), [{ message: 'unclosed $', line: 1 }]);
  assert.deepEqual(checkBalance('\\begin{itemize}\n\\item a'), [{ message: '\\begin{itemize} is not closed', line: 1 }]);
  assert.deepEqual(checkBalance('100\\% \\{ % {\n\\verb|{| $a$\n\\begin{verbatim}\n}$\n\\end{verbatim}'), []);
});

test('Polish: names and accents', () => {
  const out = html("\\begin{proof}\\'s\\k{a}\\l\\.z\\end{proof}", '\\usepackage[polish]{babel}');
  assert.match(out, /Dowód\./);
  assert.match(out, /śąłż/);
});

test('lists, tables and labels of enumerate', () => {
  assert.match(html('\\begin{enumerate}[(i)]\\item a\\item b\\end{enumerate}'), /\(ii\)/);
  assert.match(html('\\begin{tabular}{l|r}a & b \\\\ \\hline \\multicolumn{2}{c}{wide}\\end{tabular}'), /colspan="2"/);
  assert.equal(enumLabel('label=(\\alph*)', 1, 2), '(b)');
  assert.deepEqual(columnSpec('|l@{ }p{3cm}|').map((c) => c.align), ['left', 'left']);
});

test('nothing from the source reaches the page as markup', () => {
  const attack = '<img src=x onerror=alert(1)>';
  const out = html(
    `${attack} \\textbf{${attack}} \\verb|${attack}| $\\text{${attack}}$ \\url{javascript:alert(1)} \\href{data:text/html,x}{y}
\\begin{verbatim}
${attack}
\\end{verbatim}
\\begin{enumerate}[${attack}]\\item a\\end{enumerate}
\\textcolor{red" onclick="alert(1)}{z} \\includegraphics{${attack}} \\cite{${attack}} \\ref{${attack}}
\\begin{equation}\\tag{${attack}}\\label{q}x\\end{equation} \\ref{q} $\\href{javascript:alert(1)}{x}$`,
    `\\title{${attack}}\\newtheorem{t}{${attack}}`,
  );
  assert.doesNotMatch(out, /<img/);
  assert.doesNotMatch(out, /onclick="|href="(javascript|data):/);
});

test('a macro that calls itself stops', () => {
  assert.equal(typeof html('\\x', '\\newcommand{\\x}{a \\x}'), 'string');
});

test('a changed definition is not served from the cache', () => {
  const render = (value) => html('$\\v$', `\\newcommand{\\v}[1][${value}]{#1}`);
  assert.notEqual(render('a'), render('b'));
});
