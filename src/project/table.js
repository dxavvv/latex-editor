const escape = (cell) => cell.trim().replace(/([&%#_])/g, '\\$1');

/** LaTeX for a table, from rows copied out of a spreadsheet or for an empty grid. */
export function tableSource({ text, rows, columns, lines }) {
  const cells = text.trim()
    ? text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((row) => row.split(text.includes('\t') ? '\t' : /[;,]/).map(escape))
    : Array.from({ length: rows }, () => Array(columns).fill(''));
  const width = Math.max(...cells.map((row) => row.length));
  const numeric = (i) => text.trim() && cells.slice(1).length > 0 && cells.slice(1).every((row) => /^[-+\d.,\s]*$/.test(row[i] ?? ''));
  const spec = Array.from({ length: width }, (_, i) => (numeric(i) ? 'r' : 'l'));
  const [top, middle, bottom] = lines === 'booktabs' ? ['\\toprule', '\\midrule', '\\bottomrule'] : lines === 'grid' ? ['\\hline', '\\hline', '\\hline'] : ['', '', ''];
  const body = cells.map((row) => `    ${Array.from({ length: width }, (_, i) => row[i] ?? '').join(' & ')} \\\\`);
  if (lines === 'grid') body.forEach((row, i) => { if (i < body.length - 1) body[i] = `${row} \\hline`; });
  else if (middle && body.length > 1) body.splice(1, 0, `    ${middle}`);
  return ['\\begin{table}[htbp]', '  \\centering', '  \\caption{}', '  \\label{tab:}', `  \\begin{tabular}{${lines === 'grid' ? `|${spec.join('|')}|` : spec.join('')}}`, ...(top ? [`    ${top}`] : []), ...body, ...(bottom ? [`    ${bottom}`] : []), '  \\end{tabular}', '\\end{table}', ''].join('\n');
}
