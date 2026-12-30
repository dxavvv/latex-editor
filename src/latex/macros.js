// User definitions. Text is expanded in the syntax tree; math keeps its source,
// and KaTeX receives the same definitions as macros.
import { printRaw } from '@unified-latex/unified-latex-util-print-raw';
import { attached, isString, takeArgument, takeBracket } from './nodes.js';

const DEFINERS = new Set(['newcommand', 'renewcommand', 'providecommand']);
const MAX_DEPTH = 24;
const MAX_EXPANSIONS = 20000;

const macroName = (content) => content?.find((n) => n.type === 'macro')?.content;
const unwrap = (body) => (body.length === 1 && body[0].type === 'group' ? body[0].content : body);

/** Removes definitions from the tree (in place) and returns them by macro name. */
export function collectDefinitions(nodes, defs = new Map()) {
  const define = (name, body, tex, extra = {}) => {
    defs.set(name, { count: 0, fallback: null, body, tex: tex ?? printRaw(body), ...extra });
  };
  const texOf = (part) => part.raw ?? printRaw(part.content);
  // Returns `count` brace arguments, attached by the parser or following the macro.
  const take = (node, i, count) => {
    const parts = (node.args ?? []).filter((a) => a.openMark === '{').map((a) => ({ content: a.content, raw: a.raw }));
    let next = i + 1;
    while (parts.length < count) {
      const argument = takeArgument(nodes, next);
      if (!argument.content) break;
      const group = nodes[argument.next - 1];
      parts.push({ content: argument.content, raw: group.type === 'group' ? group.raw : undefined });
      next = argument.next;
    }
    return { parts, next };
  };

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'macro' && DEFINERS.has(node.content) && node.args) {
      const name = macroName(node.args.find((a) => a.content.some((n) => n.type === 'macro'))?.content);
      const { brackets } = attached(node);
      if (name && !(node.content === 'providecommand' && defs.has(name))) {
        const body = node.args.at(-1);
        define(name, unwrap(body.content), body.raw, {
          count: Number(brackets[0] ? printRaw(brackets[0]) : 0),
          fallback: brackets[1] ?? null,
          fallbackTex: brackets[1] ? printRaw(brackets[1]) : null,
        });
      }
      nodes.splice(i--, 1);
    } else if (node.type === 'macro' && node.content === 'DeclareMathOperator') {
      const star = attached(node).star || isString(nodes[i + 1], '*');
      const { parts, next } = take(node, !attached(node).braces.length && isString(nodes[i + 1], '*') ? i + 1 : i, 2);
      const name = macroName(parts[0]?.content);
      if (name && parts[1]) {
        const body = [{ type: 'macro', content: 'operatorname' }, { type: 'group', content: parts[1].content }];
        define(name, body, `\\operatorname${star ? '*' : ''}{${texOf(parts[1])}}`);
      }
      nodes.splice(i, next - i);
      i--;
    } else if (node.type === 'macro' && node.content === 'DeclarePairedDelimiter') {
      const { parts, next } = take(node, i, 3);
      const name = macroName(parts[0]?.content);
      if (name && parts[2]) {
        const [open, close] = [texOf(parts[1]), texOf(parts[2])];
        defs.set(name, { count: 1, fallback: null, body: [], paired: [open, close] });
      }
      nodes.splice(i, next - i);
      i--;
    } else if (node.type === 'macro' && node.content === 'def' && nodes[i + 1]?.type === 'macro' && nodes[i + 2]?.type === 'group') {
      define(nodes[i + 1].content, nodes[i + 2].content, nodes[i + 2].raw);
      nodes.splice(i--, 3);
    } else if (Array.isArray(node.content)) {
      collectDefinitions(node.content, defs);
    }
  }
  return defs;
}

/** The definitions in the form KaTeX's `macros` option understands. */
export function katexMacros(defs) {
  const macros = {
    '\\ensuremath': '#1', '\\qedhere': '', '\\textsc': '\\text{#1}', '\\mathbbm': '\\mathbb{#1}',
    '\\textup': '\\textrm{#1}', '\\hfill': '\\quad', '\\nobreak': '', '\\allowbreak': '',
  };
  for (const [name, def] of defs) {
    const key = `\\${name}`;
    if (def.paired) {
      const [open, close] = def.paired;
      macros[key] = `\\@ifstar{\\left${open}${key}@arg\\right${close}}{${key}@plain}`;
      macros[`${key}@arg`] = '#1';
      macros[`${key}@plain`] = `${open}#1${close}`;
    } else if (def.fallback !== null && def.count > 0) {
      macros[key] = (context) => {
        let value = def.fallbackTex;
        if (context.future().text === '[') {
          context.popToken();
          value = context.consumeArg([']']).tokens.reverse().map((t) => t.text).join(' ');
        }
        return def.tex.replace(/#([1-9])/g, (_, d) => (d === '1' ? value : `#${d - 1}`));
      };
      macros[key].cacheKey = `${def.count} ${def.fallbackTex} ${def.tex}`;
    } else macros[key] = def.tex;
  }
  return macros;
}

function substitute(body, args) {
  const out = [];
  for (let i = 0; i < body.length; i++) {
    const node = body[i];
    const digit = body[i + 1]?.type === 'string' ? /^[1-9]/.exec(body[i + 1].content)?.[0] : null;
    if (isString(node, '#') && digit) {
      out.push(...structuredClone(args[digit - 1] ?? []));
      const rest = body[i + 1].content.slice(1);
      if (rest) out.push({ ...body[i + 1], content: rest });
      i++;
      continue;
    }
    const copy = { ...node };
    delete copy.position; // a line inside the definition would mislead
    if (Array.isArray(node.content)) copy.content = substitute(node.content, args);
    if (node.args) copy.args = node.args.map((a) => ({ ...a, content: substitute(a.content, args) }));
    // Math inside a definition that uses #1 has to be rebuilt from the substituted tree.
    if (typeof node.raw === 'string' && /(?<!\\)#[1-9]/.test(node.raw)) delete copy.raw;
    out.push(copy);
  }
  return out;
}

/** Returns a new node list with user macros replaced by their bodies. */
export function expand(nodes, defs, state = { used: 0 }, depth = 0) {
  const out = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const def = node.type === 'macro' ? defs.get(node.content) : null;
    if (def && !def.paired && depth < MAX_DEPTH && state.used < MAX_EXPANSIONS) {
      state.used++;
      const args = [];
      let next = i + 1;
      const own = (node.args ?? []).filter((a) => a.openMark === '{').map((a) => a.content);
      if (def.fallback !== null && def.count > 0) {
        const optional = takeBracket(nodes, next);
        args.push(optional.content ?? def.fallback);
        next = optional.next;
      }
      while (args.length < def.count) {
        if (own.length) { args.push(own.shift()); continue; }
        const argument = takeArgument(nodes, next);
        args.push(argument.content ?? []);
        next = argument.next;
      }
      out.push(...expand(substitute(def.body, args), defs, state, depth + 1));
      i = next - 1;
      continue;
    }
    const copy = { ...node };
    if (Array.isArray(node.content)) copy.content = expand(node.content, defs, state, depth);
    if (node.args) copy.args = node.args.map((a) => ({ ...a, content: expand(a.content, defs, state, depth) }));
    out.push(copy);
  }
  return out;
}
