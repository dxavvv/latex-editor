// tabular and list numbering.
import { printRaw } from '@unified-latex/unified-latex-util-print-raw';
import { attached, braceArgs, envName, isString, lineOf, takeArgument, takeBracket } from './nodes.js';

const ALIGN = { l: 'left', c: 'center', r: 'right', p: 'left', m: 'left', b: 'left', X: 'left' };
const RULES = new Set(['hline', 'toprule', 'midrule', 'bottomrule', 'cline', 'cmidrule', 'addlinespace', 'endhead', 'endfirsthead', 'endfoot', 'endlastfoot']);

/** "|l|c p{3cm}|" -> [{align, left, right}] */
export function columnSpec(spec) {
  let text = spec.replace(/\*\{(\d+)\}\{([^{}]*)\}/g, (_, n, inner) => inner.repeat(Math.min(Number(n), 30)));
  for (let i = 0; i < 3; i++) text = text.replace(/[@!<>]\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/([pmbDS])\{[^{}]*\}/g, '$1');
  const columns = [];
  let pending = false;
  for (const c of text) {
    if (c === '|') {
      if (columns.length) columns.at(-1).right = true;
      else pending = true;
    } else if (c in ALIGN) {
      columns.push({ align: ALIGN[c], left: pending, right: false });
      pending = false;
    }
  }
  return columns;
}

export function table(renderer, node) {
  const name = envName(node);
  let content = node.content;
  const given = attached(node).braces;
  let spec = given.at(-1);
  if (!spec) {
    let at = takeBracket(content, 0).next;
    if (name === 'tabularx' || name === 'tabular*') at = takeArgument(content, at).next;
    const argument = takeArgument(content, at);
    spec = argument.content;
    content = content.slice(argument.next);
  }
  const columns = columnSpec(printRaw(spec ?? []));

  const rows = [];
  let row = { cells: [[]], rule: false, line: null };
  for (let i = 0; i < content.length; i++) {
    const item = content[i];
    if (item.type === 'macro' && (item.content === '\\' || item.content === 'tabularnewline')) {
      rows.push(row);
      row = { cells: [[]], rule: false, line: null };
    } else if (item.type === 'macro' && RULES.has(item.content)) {
      const takes = item.content === 'cline' || item.content === 'cmidrule' ? 1 : 0;
      if (!item.content.startsWith('end') && item.content !== 'addlinespace') row.rule = true;
      let next = takes ? braceArgs(item, content, i, takes).next : i + 1;
      if (isString(content[next], '(')) while (next < content.length && !isString(content[next - 1], ')')) next++;
      i = next - 1;
    } else if (isString(item, '&')) {
      row.cells.push([]);
    } else {
      row.line ??= item.type === 'whitespace' ? null : lineOf(item);
      row.cells.at(-1).push(item);
    }
  }
  rows.push(row);

  const isEmpty = (cell) => cell.every((n) => n.type === 'whitespace' || n.type === 'comment' || n.type === 'parbreak');
  let bottomRule = false;
  if (rows.length && rows.at(-1).cells.length === 1 && isEmpty(rows.at(-1).cells[0])) bottomRule = rows.pop().rule;

  const covered = new Map(); // column -> rows still covered by \multirow
  const html = rows.map((current, rowIndex) => {
    let column = 0;
    const cells = current.cells.map((cell) => {
      let body = cell;
      let span = 1;
      let height = 1;
      let align = columns[column]?.align ?? 'left';
      for (let k = 0; k < body.length; k++) {
        const macro = body[k];
        if (macro.type !== 'macro' || (macro.content !== 'multicolumn' && macro.content !== 'multirow')) continue;
        const { args } = braceArgs(macro, body, k, 3);
        if (macro.content === 'multicolumn') {
          span = Number(printRaw(args[0] ?? [])) || 1;
          align = columnSpec(printRaw(args[1] ?? []))[0]?.align ?? align;
        } else height = Math.abs(Number(printRaw(args[0] ?? []))) || 1;
        body = args[2] ?? [];
        break;
      }
      const start = column;
      column += span;
      if ((covered.get(start) ?? 0) > 0 && isEmpty(body)) {
        covered.set(start, covered.get(start) - 1);
        return '';
      }
      if (height > 1) covered.set(start, height - 1);
      const classes = [align, columns[start]?.left && 'bl', columns[column - 1]?.right && 'br'].filter(Boolean).join(' ');
      return `<td class="${classes}"${span > 1 ? ` colspan="${span}"` : ''}${height > 1 ? ` rowspan="${height}"` : ''}>${renderer.inline(body)}</td>`;
    }).join('');
    const classes = [current.rule && 'rule', bottomRule && rowIndex === rows.length - 1 && 'rule-below'].filter(Boolean).join(' ');
    return `<tr${classes ? ` class="${classes}"` : ''}${current.line ? ` data-line="${current.line}"` : ''}>${cells}</tr>`;
  }).join('');
  return `<div class="table-scroll"><table>${html}</table></div>`;
}

const roman = (n) => [['x', 10], ['ix', 9], ['v', 5], ['iv', 4], ['i', 1]].reduce((out, [r, v]) => {
  while (n >= v) { out += r; n -= v; }
  return out;
}, '');

const STYLES = {
  arabic: (n) => String(n), alph: (n) => String.fromCharCode(96 + n), Alph: (n) => String.fromCharCode(64 + n),
  roman, Roman: (n) => roman(n).toUpperCase(),
};
const SHORT = { 1: 'arabic', a: 'alph', A: 'Alph', i: 'roman', I: 'Roman' };

/** Marker of an enumerate item; understands "[(i)]" and "label=(\alph*)". */
export function enumLabel(option, depth, n) {
  const long = option && /label\s*=\s*(.*?)\\(arabic|alph|Alph|roman|Roman)\s*\*(.*?)(,|$)/.exec(option.replace(/[{}]/g, ''));
  if (long) return `${long[1]}${STYLES[long[2]](n)}${long[3]}`;
  const short = option && !option.includes('=') && /^([^1aAiI]*)([1aAiI])(.*)$/.exec(option.replace(/[{}\s]/g, ''));
  if (short) return `${short[1]}${STYLES[SHORT[short[2]]](n)}${short[3]}`;
  return [`${n}.`, `(${STYLES.alph(n)})`, `${roman(n)}.`, `${STYLES.Alph(n)}.`][(depth - 1) % 4];
}
