import { snippetCompletion } from '@codemirror/autocomplete';
import { COMMANDS, ENVIRONMENTS } from './commands.js';

const begin = (name, body) => `{${name}}${body}\\end{${name}}`;
const commands = COMMANDS.map(([name, body, detail], i) => snippetCompletion(`\\${name}${body}`, { label: `\\${name}`, detail, type: 'keyword', boost: i < 80 ? 1 : 0 }));
const beginnings = Object.entries(ENVIRONMENTS).map(([name, body]) => snippetCompletion(`\\begin${begin(name, body)}`, { label: `\\begin{${name}}`, type: 'class', boost: -1 }));
const environments = Object.entries(ENVIRONMENTS).map(([name, body]) => ({ name, body }));

const IMAGE = /\.(png|jpe?g|pdf|eps)$/i;
const CLASSES = ['article', 'report', 'book', 'beamer', 'letter', 'memoir', 'scrartcl', 'scrreprt', 'scrbook', 'standalone', 'amsart', 'IEEEtran', 'moderncv', 'extarticle', 'exam', 'tikzposter', 'llncs', 'elsarticle'];
const BIB_STYLES = ['plain', 'unsrt', 'alpha', 'abbrv', 'plainnat', 'abbrvnat', 'unsrtnat', 'ieeetr', 'IEEEtran', 'apalike', 'acm', 'siam', 'amsplain', 'amsalpha'];

/** Suggestions for the argument under the cursor, or null if the command takes free text. */
function argument(command, { index, files, packages }) {
  if (/^(eq|auto|page|name|c|C|v|labelc)?ref(range)?$/.test(command)) return index.labels.map((l) => ({ label: l.key, detail: l.context, type: 'variable' }));
  if (/^(cite|nocite|parencite|textcite|footcite|autocite|supercite|Cite|Parencite|Textcite)/.test(command)) return index.cites.map((c) => ({ label: c.key, detail: [c.author.split(/,| and /)[0], c.year].filter(Boolean).join(' '), info: c.title || undefined, type: 'constant' }));
  if (command === 'includegraphics') return files.filter((f) => IMAGE.test(f)).map((label) => ({ label, type: 'text' }));
  if (/^(input|include|subfile)$/.test(command)) return files.filter((f) => /\.(tex|tikz)$/i.test(f)).map((f) => ({ label: f.replace(/\.tex$/i, ''), type: 'text' }));
  if (command === 'bibliography') return files.filter((f) => /\.bib$/i.test(f)).map((f) => ({ label: f.replace(/\.bib$/i, ''), type: 'text' }));
  if (command === 'addbibresource') return files.filter((f) => /\.bib$/i.test(f)).map((label) => ({ label, type: 'text' }));
  if (/^(usepackage|RequirePackage)$/.test(command)) return packages.map((label) => ({ label, type: 'namespace' }));
  if (command === 'documentclass') return CLASSES.map((label) => ({ label, type: 'class' }));
  if (command === 'bibliographystyle') return BIB_STYLES.map((label) => ({ label, type: 'text' }));
  return null;
}

/** `read` returns what the project offers at this moment. */
export const completions = (read) => (context) => {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const opened = before.match(/\\(begin|end)\{([a-zA-Z*]*)$/);
  if (opened) {
    const project = read();
    const own = project.index.environments.filter((e) => !ENVIRONMENTS[e.name]).map(({ name }) => ({ name, body: '\n\t${}\n' }));
    const closing = context.state.sliceDoc(context.pos, context.pos + 1) === '}';
    return {
      from: context.pos - opened[2].length,
      validFor: /^[a-zA-Z*]*$/,
      options: [...own, ...environments].map(({ name, body }) => (opened[1] === 'end' ? { label: name, type: 'class', apply: closing ? name : `${name}}` } : {
        ...snippetCompletion(begin(name, body).slice(1), { label: name, type: 'class' }),
        // The brace that the editor closed by itself has to go.
        ...(closing && { apply: (view, completion, from, to) => snippetCompletion(begin(name, body).slice(1), { label: name }).apply(view, completion, from, to + 1) }),
      })),
    };
  }
  const inside = before.match(/\\([a-zA-Z]+)\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^{}]*)$/);
  if (inside) {
    const options = argument(inside[1], read());
    if (options) {
      const typed = inside[2].match(/[^,]*$/)[0].trimStart();
      return { from: context.pos - typed.length, options, validFor: /^[^,{}]*$/ };
    }
  }
  const command = before.match(/\\[a-zA-Z]*$/);
  if (!command || /(^|[^\\])(\\\\)+$/.test(before)) return null;
  const known = new Set(COMMANDS.map(([name]) => name));
  const own = read().index.commands.filter((c) => !known.has(c.name) && known.add(c.name))
    .map((c) => snippetCompletion(`\\${c.name}${'{${}}'.repeat(Math.min(c.args, 9))}`, { label: `\\${c.name}`, detail: 'yours', type: 'function', boost: 2 }));
  return { from: context.pos - command[0].length, options: [...own, ...commands, ...beginnings], validFor: /^\\[a-zA-Z]*(\{[a-zA-Z*]*)?$/ };
};
