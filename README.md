# LaTeX Editor

A LaTeX editor with a live preview that runs entirely in the browser. Your text never leaves your computer.

**Try it: https://dxavvv.github.io/latex-editor/**

## Features

- Preview that updates as you type, rendered in a Web Worker so typing stays smooth
- Math by [KaTeX](https://katex.org), including your own `\newcommand`, `\DeclareMathOperator` and
  `\DeclarePairedDelimiter`
- Numbered sections, theorems, equations, figures and tables, with `\ref`, `\eqref` and `\cite`
- Table of contents, footnotes, `tabular`, lists, bibliography written with `thebibliography`
- English and Polish headings (`\usepackage[polish]{babel}`)
- Warnings with line numbers; double-click the preview to jump to the source
- Open several files at once to use `\input`; your text is saved in the browser
- PDF through the browser's print dialog
- Resizable panels, light and dark theme, phone layout

## What it is not

It is not a TeX engine. It reads LaTeX and builds a web page that looks like a document, so:

- line breaks, page breaks and spacing differ from `pdflatex`,
- only a subset of LaTeX is supported; an unknown command is listed as a warning and its text is kept,
- TikZ drawings and images are shown as placeholders,
- `.bib` files are not read,
- long documents (hundreds of thousands of characters) take a few seconds to render.

Compile with a real TeX distribution before you submit anything.

## Run it

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev      # development server
npm test         # renderer tests
npm run build    # static site in dist/
npm run deploy   # build and push dist/ to the gh-pages branch
```

## How it works

`src/latex/` turns the source into HTML. The syntax tree comes from
[unified-latex](https://github.com/siefkenj/unified-latex); the renderer walks it, numbers things and hands
formulas to KaTeX exactly as written. It has no DOM dependency, so it runs in a worker and in Node tests.

Built with React, Vite, CodeMirror, unified-latex, KaTeX and the Libertinus Serif font (SIL OFL).

## License

MIT
