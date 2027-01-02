# LaTeX Editor

Write LaTeX in the browser and get a real PDF. TeX itself runs on your computer, compiled to WebAssembly: no account,
no installation, no time limit, and your files are never uploaded.

**[Open the editor](https://dxavvv.github.io/latex-editor/)**

![The project and the source on the left, the finished PDF on the right](docs/screenshot.png)

## What it does

| | |
|---|---|
| **Real TeX** | pdfLaTeX, XeLaTeX and BibTeX from TeX Live 2026, with 3869 packages that load when a document asks for them. TikZ, Beamer, siunitx, biblatex and hyphenation for 68 languages included. |
| **Fast** | After the first run only what changed is done again. A 12-page paper took about 0.6 s on the laptop this was written on. |
| **Two previews** | The PDF, and a quick preview that follows every key while TeX is still working. |
| **Back and forth** | Double-click the page to reach the source, press Ctrl+Alt+J in the source to reach the page. |
| **Projects** | Folders, pictures, `.bib` files. Opens a `.zip` from Overleaf and saves one. Drop or paste a picture to insert it. |
| **Writing help** | Suggestions for commands, labels, citations, files and packages; formulas shown on hover; folding, multiple cursors, symbols, tables from a spreadsheet. |
| **Errors** | In plain words, at the line where they are, with a hint. |
| **History** | Versions are kept as you work. Compare any of them with the present text and restore it. |
| **Sharing** | One link contains the text of the whole project. |
| **Offline** | Works without a network with everything that has been loaded before. |

Nine templates, light and dark theme, a layout for phones. Ctrl+K finds files, headings, actions and text.

## Compared with Overleaf

Overleaf is the better choice if several people write at the same time: this editor has **no live collaboration**, no
comments and no account that follows you between computers. Projects are stored in one browser, so download a `.zip` of
anything that matters.

Also missing:

- **Biber.** Use `\usepackage[backend=bibtex]{biblatex}`.
- **LuaLaTeX**, `makeindex` and programs that need `--shell-escape`, such as minted.
- Packages and fonts larger than 1.5 MB, and most fonts for languages outside Europe.

The first visit downloads about 20 MB, and a new kind of document a little more. Tested in Microsoft Edge; other
browsers should work but have not been tried.

## Development

Requires Node.js 22.12 or newer.

```sh
npm install
npm run tex      # fetch the TeX system into public/tex: about 400 MB from GitHub and CTAN, once
npm run dev      # development server
npm test         # tests of everything that runs without a browser
npm run build    # static site in dist/
npm run deploy   # publish to GitHub Pages
```

| Folder | Contents |
|---|---|
| `src/tex/` | the TeX engine, its packages, the log and SyncTeX |
| `src/latex/` | the quick preview: [unified-latex](https://github.com/siefkenj/unified-latex) parses the source, [KaTeX](https://katex.org) sets the formulas |
| `src/editor/` | the source editor, on [CodeMirror](https://codemirror.net) |
| `src/pdf/` | the PDF view, on [pdf.js](https://mozilla.github.io/pdf.js/) |
| `src/project/` | files, storage, outline, sharing |
| `scripts/runtime.js` | builds the TeX system and checks every download against its published checksum |

`src/tex/compiler.js` corrects the engine in a few places, each with the reason beside it.

## License

The editor is MIT. The engine is [Siglum](https://github.com/SiglumProject/siglum) (MIT), which runs
[BusyTeX](https://github.com/busytex/busytex), a WebAssembly build of [TeX Live](https://tug.org/texlive/). TeX programs
and packages keep their own free licences; `PACKAGES.txt` beside the published files lists the packages, and their
sources are on [CTAN](https://ctan.org). The quick preview uses the Libertinus Serif font (SIL Open Font License).
