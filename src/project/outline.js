// What the files of a project define: headings, labels, citations, commands. Fast and forgiving, because it runs while
// somebody is typing.
const LEVELS = { part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, frametitle: 3 };
const isEscaped = (line, at) => { let n = 0; while (line[at - 1 - n] === '\\') n++; return n % 2 === 1; };

/** The line without its comment. */
export function uncomment(line) {
  for (let at = line.indexOf('%'); at >= 0; at = line.indexOf('%', at + 1)) if (!isEscaped(line, at)) return line.slice(0, at);
  return line;
}

/** The text between the brace at `start` and its partner. */
function braced(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(start + 1, i);
  }
  return null;
}

const plain = (tex) => tex.replace(/\\(?:texorpdfstring)\s*\{[^{}]*\}/g, '').replace(/\\(label|index)\s*\{[^{}]*\}/g, '')
  .replace(/\\[a-zA-Z]+\*?\s?/g, '').replace(/[{}$]/g, '').replace(/~/g, ' ').replace(/\s+/g, ' ').trim();

export function parseBib(text, file) {
  const entries = [];
  for (const match of text.matchAll(/^[ \t]*@(\w+)\s*[{(]\s*([^,\s}]+)\s*,/gm)) {
    if (/^(comment|string|preamble)$/i.test(match[1])) continue;
    const end = text.indexOf('\n@', match.index + 1);
    const body = text.slice(match.index, end < 0 ? undefined : end);
    const field = (name) => {
      const at = body.match(new RegExp(`(?:^|[,\\s])${name}\\s*=\\s*`, 'i'));
      if (!at) return '';
      const start = at.index + at[0].length;
      const value = body[start] === '{' ? braced(body, start) : body[start] === '"' ? body.slice(start + 1, body.indexOf('"', start + 1)) : body.slice(start).match(/^[^,\n}]*/)[0];
      return plain(value ?? '');
    };
    entries.push({ key: match[2], type: match[1].toLowerCase(), title: field('title'), author: field('author'), year: field('year') || field('date').slice(0, 4), file, line: text.slice(0, match.index).split('\n').length });
  }
  return entries;
}

export function analyse(files) {
  const out = { headings: [], labels: [], cites: [], commands: [], environments: [], todos: [] };
  for (const [file, text] of Object.entries(files)) {
    if (typeof text !== 'string') continue;
    if (/\.bib$/i.test(file)) { out.cites.push(...parseBib(text, file)); continue; }
    if (!/\.(tex|ltx|sty|cls|tikz)$/i.test(file)) continue;
    let verbatim = false;
    text.split('\n').forEach((raw, i) => {
      const line = i + 1;
      if (/\\(begin|end)\{(verbatim|lstlisting|minted)\*?\}/.test(raw)) verbatim = /\\begin/.test(raw);
      if (verbatim) return;
      const todo = raw.match(/%\s*(TODO|FIXME)\b:?\s*(.*)/);
      if (todo) out.todos.push({ text: todo[2] || todo[1], file, line });
      const code = uncomment(raw);
      if (!code.includes('\\')) return;
      for (const m of code.matchAll(/\\(part|chapter|section|subsection|subsubsection|paragraph|frametitle)\*?\s*(?:\[[^\]]*\]\s*)?(?=\{)/g)) {
        const title = braced(code, m.index + m[0].length) ?? code.slice(m.index + m[0].length + 1);
        out.headings.push({ level: LEVELS[m[1]], title: plain(title) || '…', file, line });
      }
      for (const m of code.matchAll(/\\label\s*\{([^{}]+)\}|\blabel\s*=\s*\{?([\w:.-]+)/g)) out.labels.push({ key: m[1] ?? m[2], file, line, context: plain(code).slice(0, 60) });
      for (const m of code.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}/g)) out.cites.push({ key: m[1], type: 'bibitem', title: plain(code.slice(m.index + m[0].length)).slice(0, 80), author: '', year: '', file, line });
      for (const m of code.matchAll(/\\(?:(?:re|provide)?newcommand|(?:re|provide)command|DeclareMathOperator|DeclareRobustCommand|DeclarePairedDelimiter|NewDocumentCommand)\*?\s*\{?\s*\\([a-zA-Z]+)\s*\}?\s*(?:\[(\d)\])?/g)) {
        const body = code[m.index + m[0].length] === '{' ? braced(code, m.index + m[0].length) : null;
        const operator = m[0].match(/^\\DeclareMathOperator(\*?)/);
        out.commands.push({ name: m[1], args: Number(m[2] ?? 0), body: operator && body !== null ? `\\operatorname${operator[1]}{${body}}` : body, file, line });
      }
      for (const m of code.matchAll(/\\def\s*\\([a-zA-Z]+)((?:#\d)*)/g)) out.commands.push({ name: m[1], args: m[2].length / 2, file, line });
      for (const m of code.matchAll(/\\(?:newtheorem\*?|newenvironment|NewDocumentEnvironment|newtcolorbox|newtcbtheorem)\s*(?:\[[^\]]*\]\s*)?\{([a-zA-Z*]+)\}/g)) out.environments.push({ name: m[1], file, line });
    });
  }
  return out;
}

/** Headings in the order of the document: \input files are read where they are included. */
export function documentOutline(files, main, { headings }) {
  const byFile = Map.groupBy ? Map.groupBy(headings, (h) => h.file) : headings.reduce((map, h) => map.set(h.file, [...(map.get(h.file) ?? []), h]), new Map());
  const seen = new Set();
  const out = [];
  const visit = (file) => {
    if (seen.has(file) || typeof files[file] !== 'string') return;
    seen.add(file);
    const own = [...(byFile.get(file) ?? [])];
    files[file].split('\n').forEach((raw, i) => {
      while (own.length && own[0].line === i + 1) out.push(own.shift());
      for (const m of uncomment(raw).matchAll(/\\(?:input|include|subfile)\s*\{([^{}]+)\}/g)) {
        const name = m[1].trim();
        const folder = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : '';
        const target = [folder + name, `${folder}${name}.tex`, name, `${name}.tex`].find((p) => typeof files[p] === 'string');
        if (target) visit(target);
      }
    });
  };
  if (main) visit(main);
  return out;
}

/** Words of running text, roughly as texcount counts them: no commands, no formulas, no comments. */
export function countWords(text) {
  const start = text.indexOf('\\begin{document}');
  const body = (start < 0 ? text : text.slice(start + 16)).split('\n').map(uncomment).join('\n')
    .replace(/\\begin\{(equation|align|gather|multline|eqnarray|verbatim|lstlisting|tikzpicture|tabular|thebibliography)\*?\}[\s\S]*?\\end\{\1\*?\}/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$]*\$/g, ' ')
    .replace(/\\(begin|end|label|ref|eqref|autoref|cref|Cref|pageref|cite\w*|input|include|includegraphics|usepackage|bibliography\w*|vspace|hspace|setlength|url|color)\*?(\s*\[[^\]]*\])*(\s*\{[^{}]*\})*/g, ' ')
    .replace(/\\[a-zA-Z]+\*?|\\./g, ' ');
  return body.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
