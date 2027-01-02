// Turns the log of a TeX run into a list of problems with a file and a line.

const HINTS = [
  [/Undefined control sequence/, 'TeX does not know this command. Check the spelling, or load the package that defines it.'],
  [/Missing \$ inserted/, 'A mathematical symbol or command stands outside a formula. Put it between $…$.'],
  [/File `([^']+)' not found|I can't find file `?([^'\s]+)/, (m) => `${m[1] ?? m[2]} is neither in the project nor among the packages that come with the editor.`],
  [/Environment (\S+) undefined/, (m) => `No loaded package defines the environment ${m[1]}.`],
  [/\\begin\{([^}]*)\}.*ended by \\end\{([^}]*)\}/, (m) => `\\begin{${m[1]}} is closed by \\end{${m[2]}}. One of them is missing or misspelt.`],
  [/Runaway argument|Paragraph ended before|File ended while scanning/, 'A closing brace } is probably missing before this point.'],
  [/Extra \}, or forgotten|Too many \}'s/, 'There is one closing brace too many, or an opening one is missing.'],
  [/Misplaced alignment tab|Extra alignment tab/, 'A & stands outside a table, or a row has more cells than the table has columns. For the character itself write \\&.'],
  [/Missing number|Illegal unit of measure/, 'A length or a number was expected here, for example 2cm.'],
  [/There's no line here to end/, 'A \\\\ stands where there is no line. Leave an empty line to begin a paragraph.'],
  [/Something's wrong--perhaps a missing \\item/, 'Text in a list has to follow an \\item.'],
  [/Double (super|sub)script/, 'Two ^ or _ follow each other. Use braces: x^{a^b}.'],
  [/Unicode character (.+?) \(/, (m) => `pdfLaTeX does not know the character ${m[1]}. Switch the compiler to XeLaTeX or write the command for it.`],
  [/Option clash for package (\S+?)\.?$/, (m) => `${m[1]} is loaded twice with different options. Load it once, with all of them.`],
  [/requires Biber/, 'Write \\usepackage[backend=bibtex]{biblatex}. Biber does not run in a browser.'],
  [/Can be used only in preamble/, 'This command belongs before \\begin{document}.'],
];

export function hintFor(message) {
  for (const [pattern, hint] of HINTS) {
    const match = message.match(pattern);
    if (match) return typeof hint === 'string' ? hint : hint(match);
  }
  return null;
}

/** TeX breaks lines of its log after 79 characters. */
function joinLines(log) {
  const out = [];
  let open = false;
  for (const line of log.split(/\r?\n/)) {
    if (open) out[out.length - 1] += line;
    else out.push(line);
    open = line.length === 79;
  }
  return out;
}

export function parseLog(log, files, main) {
  const known = new Set(files);
  const folder = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : '';
  const resolve = (name) => {
    const clean = name.replace(/^(\.\/|\/)+/, '');
    return [folder + clean, clean, `${folder}${clean}.tex`, `${clean}.tex`].find((p) => known.has(p)) ?? null;
  };
  const problems = [];
  if (/^No pages of output/m.test(log) && !/^! (?!No such file or directory)|^\S+:\d+: /m.test(log)) return [{ severity: 'error', message: 'The document is empty, so there is no page to show.', file: main, line: null, hint: 'Write something after \\begin{document}.' }];
  const seen = new Set();
  const add = (severity, message, file, line) => {
    const text = message.replace(/\s+/g, ' ').trim();
    const id = `${severity}|${text}|${file}|${line}`;
    if (!text || seen.has(id)) return;
    seen.add(id);
    problems.push({ severity, message: text, file: file ?? main, line: line || null, hint: severity === 'error' ? hintFor(text) : null });
  };
  // The log shows with parentheses which file is being read.
  const stack = [];
  const current = () => stack.findLast((f) => f) ?? main;
  const lines = joinLines(log);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const error = line.match(/^(.+?\.\w+):(\d+): (.*)/);
    if (error && (known.has(error[1]) || resolve(error[1]) || /^[./]/.test(error[1]))) {
      let message = error[3];
      if (/Undefined control sequence/.test(message)) {
        // The command is the last word before the break in the line that TeX quotes.
        const quoted = lines.slice(i + 1, i + 6).find((l) => /^l\.\d+/.test(l) || /^<\w+>/.test(l));
        const command = quoted?.match(/(\\[a-zA-Z@]+|\\.)\s*$/)?.[1];
        if (command) message = `Undefined control sequence: ${command}`;
      }
      while (/^(LaTeX|Package|Class) .*Error/.test(message) && /^\(\S+\)\s/.test(lines[i + 1] ?? '')) message += ` ${lines[++i].replace(/^\(\S+\)\s*/, '')}`;
      if (!/^Emergency stop|^ ==> Fatal/.test(message)) add('error', message, resolve(error[1]), Number(error[2]));
      continue;
    }
    if (line.startsWith('! ')) {
      const at = lines.slice(i + 1, i + 12).map((l) => l.match(/^l\.(\d+)/)).find(Boolean);
      if (!/==> Fatal error|Emergency stop/.test(line) || !problems.length) add('error', line.slice(2), current(), at && Number(at[1]));
      continue;
    }
    // The engine lists some fonts twice. That is not the author's business.
    if (/fontmap entry for|^pdfTeX warning.*updmap/.test(line)) { while (/^\s*\S*.*duplicates/.test(lines[i + 1] ?? '')) i++; continue; }
    // Programs outside TeX never run here, and packages that could use one work without it.
    if (/shell.?escape/i.test(line) && /warning/i.test(line)) continue;
    const warning = line.match(/^(?:LaTeX|Package|Class|pdfTeX)(?: \S+)? [Ww]arning(?: \([^)]*\))?:\s*(.*)/);
    if (warning) {
      let message = warning[1];
      while (i + 1 < lines.length && (/^\(\S+\)\s/.test(lines[i + 1]) || (!/[.!?]\s*$/.test(message) && /^\s+\S/.test(lines[i + 1])))) message += ` ${lines[++i].replace(/^\(\S+\)\s*/, '').trim()}`;
      const at = message.match(/on input line (\d+)/);
      // The run is repeated until these are settled, so they say nothing new.
      if (!/Label\(s\) may have changed|There were undefined|Rerun to get/.test(message)) add('warning', message.replace(/\s*on input line \d+/, ''), current(), at && Number(at[1]));
      continue;
    }
    const box = line.match(/^(Overfull|Underfull) \\([hv])box \((.+?)\).*?(?:lines? (\d+)|$)/);
    if (box) {
      const wide = box[3].match(/([\d.]+)pt too (wide|high)/);
      // Less than two points nobody sees.
      if (wide && Number(wide[1]) >= 2) add('box', `${box[2] === 'h' ? 'A line runs' : 'The page runs'} ${Math.round(Number(wide[1]))} pt over the edge`, current(), box[4] && Number(box[4]));
      continue;
    }
    for (const [token, name] of line.matchAll(/\(((?:\.\/|\/)?[^\s()]+\.\w+)|[()]/g)) {
      if (name) stack.push(resolve(name));
      else if (token === '(') stack.push(null);
      else stack.pop();
    }
  }
  const order = { error: 0, warning: 1, box: 2 };
  return problems.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** What BibTeX complains about. A missing entry is left out, because LaTeX reports that with the line of the citation. */
export function parseBibLog(log, files, main) {
  const problems = [];
  const fileOf = (name) => files.find((f) => f === name || f.endsWith(`/${name}`)) ?? main;
  const lines = log.split(/\r?\n/);
  lines.forEach((line, i) => {
    const error = line.match(/^(.*?)-{2,}line (\d+) of file (.+)$/);
    if (error && !/^Warning--/.test(line)) {
      const text = error[1].trim() || lines.slice(Math.max(0, i - 2), i).join(' ').trim() || 'BibTeX cannot read this entry';
      problems.push({ severity: 'error', message: `BibTeX: ${text}`, file: fileOf(error[3].trim()), line: Number(error[2]), hint: 'Look for a missing comma, brace or quotation mark in this entry or the one before it.' });
      return;
    }
    const warning = line.match(/^Warning--(.*)/);
    if (!warning || /didn't find a database entry/.test(line)) return;
    const at = lines[i + 1]?.match(/^--line (\d+) of file (.+)$/);
    problems.push({ severity: 'warning', message: `BibTeX: ${warning[1]}`, file: at ? fileOf(at[2].trim()) : main, line: at ? Number(at[1]) : null, hint: null });
  });
  return problems;
}
