import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Viewer } from '../pdf/viewer.js';

export default function PdfPane({ ref, pdf, pages, project, onSource, children }) {
  const host = useRef(null);
  const viewer = useRef(null);
  const source = useRef(null);
  source.current = onSource;
  const [page, setPage] = useState({ number: 0, count: 0 });
  const [scale, setScale] = useState(1);

  useEffect(() => {
    viewer.current = new Viewer(host.current, { onPage: (number, count) => setPage((old) => (old.number === number && old.count === count ? old : { number, count })), onScale: setScale, onSource: (...at) => source.current(...at) });
    return () => viewer.current.destroy();
  }, [project]);
  useEffect(() => { if (pdf) viewer.current.show(pdf, pages).catch((error) => console.error(error)); }, [pdf, pages, project]);
  useImperativeHandle(ref, () => ({ toLine: (file, line) => viewer.current.toLine(file, line) }), []);

  const go = (event) => { const n = Number(event.target.value); if (n) viewer.current.scrollTo(n - 1); };
  return (
    <>
      <div className="viewer-bar" hidden={!pdf}>
        <label>Page <input key={page.number} type="number" min="1" max={page.count} defaultValue={page.number} onKeyDown={(event) => event.key === 'Enter' && go(event)} onBlur={go} /> of {page.count}</label>
        <span className="spacer" />
        <button className="plain" aria-label="Smaller" onClick={() => viewer.current.zoom(scale / 1.15)}>−</button>
        <button className="plain" title="Actual size" onClick={() => viewer.current.zoom(1)}>{Math.round(scale * 100)}%</button>
        <button className="plain" aria-label="Larger" onClick={() => viewer.current.zoom(scale * 1.15)}>+</button>
        <button className="plain" onClick={() => viewer.current.fitTo('width')}>Width</button>
        <button className="plain" onClick={() => viewer.current.fitTo('page')}>Page</button>
      </div>
      <div className="pdf" ref={host} tabIndex={0} aria-label="PDF" hidden={!pdf} />
      {!pdf && children}
    </>
  );
}
