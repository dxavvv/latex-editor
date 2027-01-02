// The CodeMirror extensions of the editor: language, folding, keys, tooltips, colours.
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, toggleComment } from '@codemirror/commands';
import { HighlightStyle, StreamLanguage, bracketMatching, foldGutter, foldKeymap, foldService, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { lintGutter } from '@codemirror/lint';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { EditorSelection, EditorState, Prec } from '@codemirror/state';
import { EditorView, crosshairCursor, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, hoverTooltip, keymap, lineNumbers, rectangularSelection } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import katex from 'katex';
import { completions } from './completion.js';

const language = StreamLanguage.define({ ...stex, languageData: { commentTokens: { line: '%' }, closeBrackets: { brackets: ['(', '[', '{', '$'] } } });

const colours = HighlightStyle.define([
  { tag: tags.comment, color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: [tags.tagName, tags.keyword, tags.modifier], color: 'var(--syntax-command)' },
  { tag: [tags.atom, tags.string, tags.literal], color: 'var(--syntax-argument)' },
  { tag: [tags.number, tags.variableName, tags.special(tags.variableName)], color: 'var(--syntax-math)' },
  { tag: [tags.bracket, tags.punctuation], color: 'var(--syntax-bracket)' },
  { tag: tags.invalid, color: 'var(--error)' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: 'var(--editor-size)', backgroundColor: 'var(--panel)', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '10px 0 40vh' },
  '.cm-line': { padding: '0 14px 0 6px' },
  '.cm-gutters': { backgroundColor: 'var(--panel)', color: 'var(--faint)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'var(--active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--active-line)', color: 'var(--text)' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--selection) !important' },
  '.cm-selectionMatch': { backgroundColor: 'var(--match)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--match)', outline: 'none' },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--hover)', border: 'none', color: 'var(--muted)', padding: '0 6px' },
  '.cm-panels': { backgroundColor: 'var(--bg)', color: 'var(--text)', borderColor: 'var(--line)' },
  '.cm-tooltip': { backgroundColor: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 6px 24px #0003' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--accent)', color: 'var(--on-accent)' },
  '.cm-completionDetail': { color: 'inherit', opacity: '.65', fontStyle: 'normal' },
  '.cm-searchMatch': { backgroundColor: 'var(--match)' },
  '.cm-searchMatch-selected': { backgroundColor: 'var(--selection)' },
});

/** Folds environments and everything below a heading. */
const folding = foldService.of((state, from, to) => {
  const text = state.sliceDoc(from, to);
  const open = text.match(/\\begin\{([^}]+)\}/);
  if (open) {
    let depth = 0;
    for (let n = state.doc.lineAt(from).number; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      for (const m of line.text.matchAll(/\\(begin|end)\{([^}]+)\}/g)) {
        if (m[2] !== open[1]) continue;
        depth += m[1] === 'begin' ? 1 : -1;
        if (depth === 0) return line.from > to ? { from: to, to: line.from + m.index } : null;
      }
    }
    return null;
  }
  const order = ['chapter', 'section', 'subsection', 'subsubsection'];
  const heading = text.match(/^\s*\\(chapter|section|subsection|subsubsection)\b/);
  if (!heading) return null;
  const level = order.indexOf(heading[1]);
  const first = state.doc.lineAt(from).number;
  let last = first;
  for (let n = first + 1; n <= state.doc.lines; n++) {
    const line = state.doc.line(n).text;
    const next = line.match(/^\s*\\(chapter|section|subsection|subsubsection)\b/);
    if ((next && order.indexOf(next[1]) <= level) || /\\end\{document\}|\\bibliography\b|\\begin\{thebibliography\}/.test(line)) break;
    last = n;
  }
  while (last > first && !state.doc.line(last).text.trim()) last--;
  return last > first ? { from: to, to: state.doc.line(last).to } : null;
});

/** Puts the selection between two pieces of text, or takes them away if they are there. */
export const wrap = (left, right) => (view) => {
  view.dispatch(view.state.changeByRange((range) => {
    const { doc } = view.state;
    if (doc.sliceString(range.from - left.length, range.from) === left && doc.sliceString(range.to, range.to + right.length) === right) {
      return { changes: [{ from: range.from - left.length, to: range.from }, { from: range.to, to: range.to + right.length }], range: EditorSelection.range(range.from - left.length, range.to - left.length) };
    }
    return { changes: [{ from: range.from, insert: left }, { from: range.to, insert: right }], range: EditorSelection.range(range.from + left.length, range.to + left.length) };
  }), { scrollIntoView: true, userEvent: 'input' });
  view.focus();
  return true;
};

/** Enter inside a list begins the next \item; on an empty \item it leaves the list. */
function continueList(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1) return false;
  const line = state.doc.lineAt(range.from);
  const item = line.text.match(/^(\s*)\\item(\[[^\]]*\])?\s*(.*)$/);
  if (!item || range.from < line.from + item[1].length + 5) return false;
  const label = item[2] ? '[] ' : ' ';
  if (!item[3].trim()) {
    const end = state.doc.lines > line.number ? state.doc.line(line.number + 1) : null;
    if (!end || !/^\s*\\end\{(itemize|enumerate|description)\}/.test(end.text)) return false;
    view.dispatch({ changes: { from: line.from, to: end.from }, selection: { anchor: end.to - (end.from - line.from) }, userEvent: 'input' });
    return true;
  }
  const insert = `\n${item[1]}\\item${label}`;
  view.dispatch({ changes: { from: range.from, insert }, selection: { anchor: range.from + insert.length - (item[2] ? 2 : 0) }, scrollIntoView: true, userEvent: 'input' });
  return true;
}

/** The formula around a position, without its delimiters. */
export function formulaAt(text, at) {
  const from = Math.max(0, at - 3000);
  const part = text.slice(from, at + 3000);
  for (const m of part.matchAll(/\\begin\{(equation|align|gather|multline|alignat|displaymath)(\*?)\}([\s\S]*?)\\end\{\1\2\}|\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$|\\\(([\s\S]*?)\\\)|(?<!\\)\$((?:\\.|[^$\\\n]|\n(?!\s*\n))+)\$/g)) {
    const start = from + m.index;
    if (at < start || at > start + m[0].length) continue;
    const [, name, , env, bracket, dollars, paren, inline] = m;
    const body = env ?? bracket ?? dollars ?? paren ?? inline;
    const aligned = { align: 'aligned', alignat: 'aligned', gather: 'gathered', multline: 'gathered' }[name];
    return { from: start, to: start + m[0].length, tex: aligned ? `\\begin{${aligned}}${body}\\end{${aligned}}` : body, display: paren === undefined && inline === undefined };
  }
  return null;
}

const tooltips = (read) => hoverTooltip((view, at) => {
  const line = view.state.doc.lineAt(at);
  const project = read();
  for (const m of line.text.matchAll(/\\([a-zA-Z]*(?:ref|cite[a-zA-Z]*))\*?(?:\[[^\]]*\])*\{([^{}]+)\}/g)) {
    const end = line.from + m.index + m[0].length;
    const start = end - m[2].length - 1;
    if (at < start || at >= end) continue;
    const keys = m[2].split(',').map((k) => k.trim());
    const list = /cite/i.test(m[1]) ? project.index.cites : project.index.labels;
    return {
      pos: start, end: end - 1, create: () => {
        const dom = document.createElement('div');
        dom.className = 'hint';
        for (const key of keys) {
          const found = list.find((l) => l.key === key);
          const row = dom.appendChild(document.createElement('p'));
          row.textContent = found ? [found.author, found.title || found.context, found.year].filter(Boolean).join(' · ') || `${found.file}, line ${found.line}` : `“${key}” is not defined in this project.`;
        }
        return { dom };
      },
    };
  }
  const formula = formulaAt(view.state.doc.toString(), at);
  if (!formula) return null;
  return {
    pos: formula.from, end: formula.to, above: true, create: () => {
      const dom = document.createElement('div');
      dom.className = 'hint formula';
      const macros = Object.fromEntries(project.macros ?? []);
      katex.render(formula.tex.replace(/\\(label|tag)\*?\{[^}]*\}|\\(nonumber|notag)\b/g, ''), dom, { throwOnError: false, displayMode: formula.display, macros, maxExpand: 500 });
      return { dom };
    },
  };
}, { hideOnChange: true });

export const extensions = (read, actions) => [
  language, syntaxHighlighting(colours), theme, folding,
  lineNumbers(), highlightActiveLineGutter(), foldGutter(), lintGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
  EditorState.allowMultipleSelections.of(true), EditorState.tabSize.of(4), indentUnit.of('  '), indentOnInput(), bracketMatching(), closeBrackets(),
  rectangularSelection(), crosshairCursor(), highlightActiveLine(), highlightSelectionMatches(), search({ top: true }), EditorView.lineWrapping,
  autocompletion({ override: [completions(read)], icons: false, activateOnCompletion: (c) => /^\\(\w*ref|\w*cite\w*|includegraphics|input|include|usepackage|documentclass|bibliography|bibliographystyle|addbibresource)$/.test(c.label), maxRenderedOptions: 60 }), tooltips(read),
  Prec.high(keymap.of([
    { key: 'Enter', run: continueList },
    { key: 'Mod-Enter', run: () => { actions().compile(); return true; } },
    { key: 'Mod-b', run: wrap('\\textbf{', '}') }, { key: 'Mod-i', run: wrap('\\textit{', '}') },
    { key: 'Mod-Shift-m', run: wrap('$', '$') }, { key: 'Mod-/', run: toggleComment },
    { key: 'Mod-Alt-j', run: () => { actions().showInPdf(); return true; } },
  ])),
  keymap.of([{ key: 'Tab', run: indentMore, shift: indentLess }, ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap]),
];
