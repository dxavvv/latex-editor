# LaTeX Editor

Write LaTeX on the left, see the page on the right. Everything runs in your browser: no installation, no
account, and your text never leaves your computer.

**[Open the editor](https://dxavvv.github.io/latex-editor/)**

![LaTeX source on the left, the typeset page on the right](docs/screenshot.png)

## Features

| | |
|---|---|
| **Live preview** | Updates as you type. Double-click a paragraph to jump to its source. |
| **Math** | Typeset with [KaTeX](https://katex.org): inline, display, `align`, numbered equations, matrices. |
| **Your macros** | `\newcommand`, `\DeclareMathOperator`, `\DeclarePairedDelimiter`. |
| **Structure** | Sections, theorems, proofs, tables, footnotes, table of contents, bibliography. |
| **References** | `\label`, `\ref`, `\eqref`, `\cite`, numbered automatically. |
| **Warnings** | Listed with line numbers. An unknown command does not break the page. |
| **Files** | Open several `.tex` files to use `\input`. Work is saved in the browser. |
| **Export** | Save the `.tex` file, or print the page to PDF. |

English and Polish headings, light and dark theme, works on a phone screen.

## Limitations

This is a previewer, not a TeX engine.

- Line breaks, page breaks and spacing differ from `pdflatex`.
- Only a subset of LaTeX is supported.
- TikZ drawings and images appear as placeholders.
- `.bib` files are not read. Use `thebibliography`.
- A very long document takes a few seconds to render the first time.

Compile with a real TeX distribution before you submit anything.

## Development

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev      # development server
npm test         # renderer tests
npm run build    # static site in dist/
npm run deploy   # publish to GitHub Pages
```

The renderer is in `src/latex/`. [unified-latex](https://github.com/siefkenj/unified-latex) parses the
source, the renderer turns the tree into HTML and passes each formula to KaTeX as written. It runs in a
Web Worker and does not touch the DOM, so it is tested directly in Node.

## License

MIT. The preview uses the Libertinus Serif font (SIL Open Font License).
