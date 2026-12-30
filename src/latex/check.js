// The parser accepts unbalanced input silently, so braces, $ and environments are checked here.
const VERBATIM = new Set(['verbatim', 'verbatim*', 'lstlisting', 'minted', 'comment']);

export function checkBalance(source) {
  const problems = [];
  const braces = [];
  const envs = [];
  let math = null;
  let line = 1;
  const report = (message, at = line) => problems.push({ message, line: at });

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\n') {
      // A blank line cannot occur inside math, so an open $ is reported where it started.
      if (math && /^[ \t\r]*\n/.test(source.slice(i + 1, i + 200))) {
        report('unclosed $', math.line);
        math = null;
      }
      line++;
    } else if (c === '%') {
      while (i + 1 < source.length && source[i + 1] !== '\n') i++;
    } else if (c === '\\') {
      const rest = source.slice(i, i + 80);
      const verb = /^\\verb\*?([^a-zA-Z*\s])/.exec(rest);
      if (verb) {
        const end = source.indexOf(verb[1], i + verb[0].length);
        if (end >= 0) i = end;
        continue;
      }
      const env = /^\\(begin|end)\s*\{([^{}\n]*)\}/.exec(rest);
      if (!env) { i++; continue; }
      const [all, kind, name] = env;
      i += all.length - 1;
      if (braces.length) continue; // inside a definition such as \newenvironment
      if (kind === 'begin') {
        envs.push({ name, line });
        if (VERBATIM.has(name)) {
          const end = source.indexOf(`\\end{${name}}`, i);
          const skipped = source.slice(i + 1, end < 0 ? source.length : end);
          line += skipped.split('\n').length - 1;
          i += skipped.length;
        }
      } else {
        const at = envs.findLastIndex((e) => e.name === name);
        if (at < 0) report(`\\end{${name}} without \\begin{${name}}`);
        else for (const open of envs.splice(at).slice(1)) report(`\\begin{${open.name}} is not closed`, open.line);
      }
    } else if (c === '{') {
      braces.push(line);
    } else if (c === '}') {
      if (braces.length) braces.pop();
      else report('unmatched }');
    } else if (c === '$') {
      const mark = source[i + 1] === '$' ? '$$' : '$';
      if (mark === '$$') i++;
      math = math ? null : { line };
    }
  }

  if (math) report('unclosed $', math.line);
  for (const at of braces) report('unclosed {', at);
  for (const open of envs) report(`\\begin{${open.name}} is not closed`, open.line);
  return problems;
}
