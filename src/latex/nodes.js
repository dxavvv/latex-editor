// Small helpers for the unified-latex syntax tree.
export const envName = (node) => (typeof node.env === 'string' ? node.env : node.env?.content ?? '');
export const lineOf = (node) => node?.position?.start?.line ?? null;
export const isSpace = (node) => node?.type === 'whitespace' || node?.type === 'comment' || node?.type === 'parbreak';
export const isString = (node, text) => node?.type === 'string' && node.content === text;

/** Arguments the parser already attached to a macro or environment, split by bracket type. */
export function attached(node) {
  const args = node.args ?? [];
  return {
    braces: args.filter((a) => a.openMark === '{').map((a) => a.content),
    brackets: args.filter((a) => a.openMark === '[').map((a) => a.content),
    star: args.some((a) => a.openMark === '' && a.content.length === 1 && isString(a.content[0], '*')),
    body: args.length && args.at(-1).openMark === '' ? args.at(-1).content : [],
  };
}

const skipSpace = (nodes, i) => { while (isSpace(nodes[i])) i++; return i; };

/** Reads "[...]" written as plain strings, starting at index i. */
export function takeBracket(nodes, i) {
  let j = skipSpace(nodes, i);
  if (!isString(nodes[j], '[')) return { content: null, next: i };
  const content = [];
  let depth = 1;
  for (j++; j < nodes.length; j++) {
    if (isString(nodes[j], '[')) depth++;
    if (isString(nodes[j], ']') && --depth === 0) return { content, next: j + 1 };
    content.push(nodes[j]);
  }
  return { content: null, next: i };
}

/** Reads one argument: a group, or a single token. */
export function takeArgument(nodes, i) {
  const j = skipSpace(nodes, i);
  const node = nodes[j];
  if (!node) return { content: null, next: i };
  return { content: node.type === 'group' ? node.content : [node], next: j + 1 };
}

/**
 * The first `count` brace arguments of a macro, whether the parser attached them or
 * they follow as groups. `next` is the index of the first node not consumed.
 */
export function braceArgs(node, nodes, i, count) {
  const found = attached(node).braces.slice(0, count);
  let next = i + 1;
  while (found.length < count) {
    next = takeBracket(nodes, next).next;
    const j = skipSpace(nodes, next);
    if (nodes[j]?.type !== 'group') break;
    found.push(nodes[j].content);
    next = j + 1;
  }
  return { args: found, next };
}

/** Splits a node list wherever `isBoundary` matches; the boundary nodes are dropped. */
export function splitNodes(nodes, isBoundary) {
  const parts = [[]];
  for (const node of nodes) {
    if (isBoundary(node)) parts.push([]);
    else parts.at(-1).push(node);
  }
  return parts;
}
