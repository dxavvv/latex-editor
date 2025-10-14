import latex from 'latex.js';

export async function compileLaTeX(code) {
  try {
    const generator = new latex.HTMLGenerator({ hyphenate: false });
    const doc = latex.parse(code, { generator: generator });
    const pdfBuffer = await generator.renderPdf(); // returns ArrayBuffer
    return pdfBuffer;
  } catch (err) {
    console.error('LaTeX compilation error:', err);
    return null;
  }
}
