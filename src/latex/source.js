// Parsing: keeps the source of every formula and splices in \input files.
import { parse } from '@unified-latex/unified-latex-util-parse';
import { printRaw } from '@unified-latex/unified-latex-util-print-raw';
import { takeArgument } from './nodes.js';

const MATH = new Set(['inlinemath', 'displaymath', 'mathenv']);
const DELIMITERS = [/^(\$\$|\$|\\\[|\\\()|(\$\$|\$|\\\]|\\\))$/g, /^\\begin\s*\{[^{}]*\}|\\end\s*\{[^{}]*\}$/g];

export const fileKey = (name) => name.replace(/^.*[\\/]/, '').replace(/\.tex$/i, '').toLowerCase();

/** The text between the brace at `open` and its partner. */
export function braceContent(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') i++;
    else if (c === '%') { while (i + 1 < source.length && source[i + 1] !== '\n') i++; }
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return source.slice(open + 1, i).replace(/(?<!\\)%.*$/gm, '');
  }
  return source.slice(open + 1);
}

// `raw` is the source text of a formula, a group or a {argument}. A node's own
// position does not cover its arguments, so braces are matched in the source.
function annotate(nodes, source, keepPositions) {
  for (const node of nodes) {
    if (MATH.has(node.type) && node.position) {
      const whole = source.slice(node.position.start.offset, node.position.end.offset);
      node.raw = whole.replace(DELIMITERS[whole.startsWith('\\begin') ? 1 : 0], '').replace(/(?<!\\)%.*$/gm, '');
    } else if (node.type === 'group' && node.position) {
      node.raw = braceContent(source, node.position.start.offset);
    }
    for (const arg of node.args ?? []) {
      const start = arg.content[0]?.position?.start.offset;
      if (arg.openMark === '{' && start !== undefined) arg.raw = braceContent(source, source.lastIndexOf('{', start - (source[start] === '{' ? 1 : 0)));
      annotate(arg.content, source, keepPositions);
    }
    // verbatim content is a string, everything else a node list
    if (Array.isArray(node.content)) annotate(node.content, source, keepPositions);
    if (!keepPositions) delete node.position;
  }
}

/**
 * Parses `source`. `files` maps a file key to its text; missing ones are reported
 * by name. Positions of included files are dropped, so that no line number points
 * into the wrong file.
 */
export function parseSource(source, files, warn, depth = 0) {
  const nodes = parse(source).content;
  annotate(nodes, source, depth === 0);
  const splice = (list) => {
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (node.type === 'macro' && (node.content === 'input' || node.content === 'include')) {
        const own = node.args?.find((a) => a.openMark === '{')?.content;
        const argument = own ? { content: own, next: i + 1 } : takeArgument(list, i + 1);
        const name = printRaw(argument.content ?? []).trim();
        const text = files[fileKey(name)];
        let included = [];
        if (text === undefined) warn(`\\${node.content}{${name}}: open this file together with the main one`, node.position?.start.line);
        else if (depth < 5) included = parseSource(text, files, warn, depth + 1);
        list.splice(i, argument.next - i, ...included);
        i += included.length - 1;
      } else if (Array.isArray(node.content)) splice(node.content);
    }
  };
  splice(nodes);
  return nodes;
}
