const sources = import.meta.glob('../templates/**/*.{tex,bib}', { query: '?raw', import: 'default', eager: true });

const KINDS = [
  ['article', 'Article', 'Title, abstract, theorems, a table and a drawing'], ['beamer', 'Slides', 'A talk made with Beamer'],
  ['thesis', 'Thesis', 'Chapters in separate files and a bibliography'], ['homework', 'Problem set', 'Problems with solutions'],
  ['report-pl', 'Artykuł po polsku', 'Polskie litery, przenoszenie wyrazów i nagłówki'], ['cv', 'CV', 'One page'],
  ['letter', 'Letter', 'A formal letter'], ['tikz', 'TikZ picture', 'A single drawing, cropped to its size'],
];

const filesOf = (kind) => {
  const prefix = `../templates/${kind}/`;
  return Object.fromEntries(Object.entries(sources).filter(([path]) => path.startsWith(prefix)).map(([path, text]) => [path.slice(prefix.length), text]));
};

const EMPTY = '\\documentclass{article}\n\\usepackage{amsmath}\n\n\\begin{document}\n\n\n\n\\end{document}\n';
export const TEMPLATES = [{ id: 'empty', name: 'Empty document', about: 'Only the frame', files: { 'main.tex': EMPTY } }, ...KINDS.map(([id, name, about]) => ({ id, name, about, files: filesOf(id) }))];
