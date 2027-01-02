// What the editor suggests. In the templates ${} marks the places the cursor visits.
const args = (names, n = 1) => names.split(' ').map((name) => [name, '{${}}'.repeat(n)]);

export const COMMANDS = [
  ['documentclass', '{${article}}', 'class of the document'], ['usepackage', '{${}}', 'load a package'],
  ['section', '{${}}', 'heading'], ['subsection', '{${}}', 'heading'], ['subsubsection', '{${}}', 'heading'], ['chapter', '{${}}', 'heading'], ['paragraph', '{${}}', 'heading'],
  ['textbf', '{${}}', 'bold'], ['textit', '{${}}', 'italic'], ['emph', '{${}}', 'emphasis'], ['underline', '{${}}', 'underlined'], ['texttt', '{${}}', 'typewriter'], ['textsc', '{${}}', 'small capitals'], ['textsf', '{${}}', 'sans serif'],
  ['label', '{${}}', 'name for a reference'], ['ref', '{${}}', 'number of a label'], ['eqref', '{${}}', 'number of an equation'], ['autoref', '{${}}', 'hyperref'], ['cref', '{${}}', 'cleveref'], ['Cref', '{${}}', 'cleveref'], ['pageref', '{${}}', 'page of a label'],
  ['cite', '{${}}', 'citation'], ['citep', '{${}}', 'natbib'], ['citet', '{${}}', 'natbib'], ['parencite', '{${}}', 'biblatex'], ['textcite', '{${}}', 'biblatex'],
  ['includegraphics', '[width=${0.8}\\linewidth]{${}}', 'picture'], ['caption', '{${}}', 'caption'], ['input', '{${}}', 'read a file'], ['include', '{${}}', 'read a file on a new page'],
  ['item', ' ${}', 'entry of a list'], ['footnote', '{${}}', 'footnote'], ['href', '{${https://}}{${text}}', 'link'], ['url', '{${https://}}', 'address'],
  ['newcommand', '{\\${name}}[${}]{${}}', 'define a command'], ['renewcommand', '{\\${name}}{${}}', 'redefine a command'], ['DeclareMathOperator', '{\\${name}}{${name}}', 'amsmath'], ['newtheorem', '{${theorem}}{${Theorem}}[${section}]', 'kind of theorem'],
  ['bibliography', '{${references}}', 'BibTeX file'], ['bibliographystyle', '{${plain}}', 'BibTeX style'], ['addbibresource', '{${references.bib}}', 'biblatex'], ['printbibliography', '', 'biblatex'], ['bibitem', '{${key}} ${}', 'entry of the bibliography'],
  ['title', '{${}}'], ['author', '{${}}'], ['date', '{${\\today}}'], ['maketitle', ''], ['tableofcontents', ''], ['today', ''], ['appendix', ''], ['newpage', ''], ['clearpage', ''], ['noindent', ''], ['centering', ''],
  ['frac', '{${}}{${}}', 'fraction'], ['dfrac', '{${}}{${}}', 'fraction'], ['tfrac', '{${}}{${}}', 'fraction'], ['binom', '{${n}}{${k}}', 'binomial'], ['sqrt', '{${}}', 'root'], ['sum', '_{${i=1}}^{${n}} ${}', 'sum'], ['prod', '_{${i=1}}^{${n}} ${}', 'product'], ['int', '_{${a}}^{${b}} ${} \\,d${x}', 'integral'], ['lim', '_{${x \\to 0}} ${}', 'limit'],
  ['left', '( ${} \\right)', 'growing brackets'], ['overset', '{${}}{${}}'], ['underset', '{${}}{${}}'], ['overbrace', '{${}}^{${}}'], ['underbrace', '{${}}_{${}}'], ['stackrel', '{${}}{${}}'],
  ['textcolor', '{${red}}{${}}', 'xcolor'], ['color', '{${red}}', 'xcolor'], ['colorbox', '{${yellow}}{${}}', 'xcolor'], ['multicolumn', '{${}}{${c}}{${}}', 'joined cells'], ['multirow', '{${}}{*}{${}}', 'multirow'],
  ['toprule', '', 'booktabs'], ['midrule', '', 'booktabs'], ['bottomrule', '', 'booktabs'], ['hline', ''], ['cline', '{${1-2}}'],
  ['vspace', '{${1em}}'], ['hspace', '{${1em}}'], ['setlength', '{\\${parindent}}{${0pt}}'], ['setcounter', '{${section}}{${}}'], ['hfill', ''], ['vfill', ''], ['medskip', ''], ['bigskip', ''], ['smallskip', ''], ['quad', ''], ['qquad', ''],
  ['tikz', '[${}]{${}}', 'small drawing'], ['draw', '[${}] (${0,0}) -- (${1,1});', 'TikZ'], ['node', '[${}] at (${0,0}) {${}};', 'TikZ'], ['fill', '[${}] (${0,0}) circle (${2pt});', 'TikZ'], ['usetikzlibrary', '{${arrows.meta}}', 'TikZ'],
  ['qty', '{${}}{${\\metre}}', 'siunitx'], ['num', '{${}}', 'siunitx'], ['unit', '{${}}', 'siunitx'], ['SI', '{${}}{${}}', 'siunitx'],
  ['frametitle', '{${}}', 'beamer'], ['usetheme', '{${metropolis}}', 'beamer'], ['pause', '', 'beamer'], ['alert', '{${}}', 'beamer'], ['institute', '{${}}', 'beamer'],
  ...args('mathbb mathcal mathfrak mathbf mathrm mathit mathsf mathscr boldsymbol operatorname text hat bar vec dot ddot tilde widehat widetilde overline thispagestyle pagestyle pagenumbering hypersetup geometry index marginpar fbox mbox tag substack phantom'),
  ...('alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega infty partial nabla '
    + 'forall exists nexists in notin ni subset subseteq supset supseteq cup cap setminus emptyset varnothing leq geq neq approx equiv sim simeq cong propto ll gg prec succ mid nmid parallel perp to gets rightarrow leftarrow Rightarrow Leftarrow '
    + 'leftrightarrow Leftrightarrow implies iff mapsto hookrightarrow uparrow downarrow longrightarrow times div pm mp cdot cdots ldots dots vdots ddots circ bullet star oplus otimes wedge vee neg land lor therefore because '
    + 'sin cos tan cot arcsin arccos arctan sinh cosh tanh log ln exp min max sup inf det dim ker gcd deg arg Pr limsup liminf angle triangle square blacksquare hbar ell Re Im aleph langle rangle lfloor rfloor lceil rceil lvert rvert lVert rVert '
    + 'displaystyle textstyle bfseries itshape ttfamily small footnotesize large Large LARGE huge normalsize tiny LaTeX nonumber qedhere allowdisplaybreaks').split(' ').map((name) => [name, '']),
];

const TABLE = '{${lcc}}\n\t${A} & ${B} & ${C} \\\\\n';
export const ENVIRONMENTS = {
  itemize: '\n\t\\item ${}\n', enumerate: '\n\t\\item ${}\n', description: '\n\t\\item[${}] ${}\n',
  equation: '\n\t${}\n', 'equation*': '\n\t${}\n', align: '\n\t${} &= ${}\n', 'align*': '\n\t${} &= ${}\n', gather: '\n\t${}\n', multline: '\n\t${}\n', split: '\n\t${}\n', cases: '\n\t${} & \\text{${}} \\\\\n\t${}\n', subequations: '\n\t${}\n',
  matrix: '\n\t${} & ${}\n', pmatrix: '\n\t${} & ${}\n', bmatrix: '\n\t${} & ${}\n', vmatrix: '\n\t${} & ${}\n', array: '{${cc}}\n\t${}\n',
  figure: '[${htbp}]\n\t\\centering\n\t\\includegraphics[width=${0.8}\\linewidth]{${}}\n\t\\caption{${}}\n\t\\label{fig:${}}\n',
  table: '[${htbp}]\n\t\\centering\n\t\\caption{${}}\n\t\\label{tab:${}}\n\t\\begin{tabular}{${lcc}}\n\t\t${} & & \\\\\n\t\\end{tabular}\n',
  tabular: TABLE, tabularx: '{\\linewidth}{${lX}}\n\t${}\n', longtable: TABLE, center: '\n\t${}\n', abstract: '\n${}\n', quote: '\n\t${}\n', quotation: '\n\t${}\n', verbatim: '\n${}\n',
  lstlisting: '[language=${Python}]\n${}\n', minipage: '{${0.48}\\linewidth}\n\t${}\n', multicols: '{${}}\n${}\n', titlepage: '\n\t${}\n', document: '\n${}\n', thebibliography: '{${}}\n\t\\bibitem{${}} ${}\n',
  theorem: '\n\t${}\n', lemma: '\n\t${}\n', proposition: '\n\t${}\n', corollary: '\n\t${}\n', definition: '\n\t${}\n', example: '\n\t${}\n', remark: '\n\t${}\n', proof: '\n\t${}\n',
  tikzpicture: '\n\t${}\n', axis: '[xlabel=${x}, ylabel=${y}]\n\t\\addplot {${x^2}};\n', frame: '{${Title}}\n\t${}\n', block: '{${Title}}\n\t${}\n', columns: '\n\t\\begin{column}{${0.5}\\textwidth}\n\t\t${}\n\t\\end{column}\n', algorithm: '\n\t${}\n', algorithmic: '[1]\n\t\\State ${}\n', tcolorbox: '[title=${}]\n\t${}\n',
};

export const SYMBOLS = [
  ['Greek', 'alpha beta gamma delta varepsilon zeta eta theta kappa lambda mu nu xi pi rho sigma tau varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'],
  ['Relations', 'leq geq neq approx equiv sim simeq cong propto ll gg mid nmid parallel perp in notin subset subseteq supset supseteq prec succ models vdash'],
  ['Operators', 'pm mp times div cdot circ oplus otimes cup cap setminus wedge vee neg sum prod int iint oint bigcup bigcap partial nabla'],
  ['Arrows', 'to gets Rightarrow Leftarrow Leftrightarrow iff mapsto hookrightarrow twoheadrightarrow longrightarrow uparrow downarrow updownarrow rightharpoonup nearrow searrow'],
  ['Other', 'infty forall exists nexists emptyset varnothing aleph hbar ell Re Im angle triangle square therefore because ldots cdots vdots ddots langle rangle lfloor rfloor lceil rceil'],
].map(([name, list]) => [name, list.split(' ').map((s) => `\\${s}`)]);
SYMBOLS.push(['Letters', ['N', 'Z', 'Q', 'R', 'C', 'F', 'P', 'E'].map((c) => `\\mathbb{${c}}`).concat(['A', 'B', 'F', 'L', 'O', 'P'].map((c) => `\\mathcal{${c}}`), ['g', 'p'].map((c) => `\\mathfrak{${c}}`))]);
