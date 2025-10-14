import React, { useState } from 'react';
import SplitPane from 'react-split-pane';
import Editor from './components/Editor';
import PdfViewer from './components/PdfViewer';
import { compileLaTeX } from './latexCompiler';

function App() {
  const [texCode, setTexCode] = useState(`\\documentclass{article}\n\\begin{document}\nHello World!\n\\end{document}`);
  const [pdfData, setPdfData] = useState(null);

  const handleCompile = async (code) => {
    setTexCode(code);
    const pdf = await compileLaTeX(code);
    setPdfData(pdf);
  };

  return (
    <SplitPane split="vertical" minSize={200} defaultSize="50%">
      <Editor code={texCode} onChange={handleCompile} />
      <PdfViewer pdfData={pdfData} />
    </SplitPane>
  );
}

export default App;
