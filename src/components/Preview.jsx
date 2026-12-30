import { useLayoutEffect, useRef } from 'react';

/** Replaces only the blocks that changed, so long documents do not flicker or jump. */
function update(page, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const before = [...page.childNodes];
  const after = [...template.content.childNodes];
  let head = 0;
  while (head < before.length && head < after.length && before[head].isEqualNode(after[head])) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before.at(-1 - tail).isEqualNode(after.at(-1 - tail))) tail++;
  const anchor = before[before.length - tail] ?? null;
  for (const node of before.slice(head, before.length - tail)) node.remove();
  for (const node of after.slice(head, after.length - tail)) page.insertBefore(node, anchor);
}

export default function Preview({ html, onJump }) {
  const page = useRef(null);
  useLayoutEffect(() => update(page.current, html), [html]);

  // Links inside the document scroll the preview without touching the address bar.
  const click = (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    page.current.querySelector(`#${CSS.escape(link.getAttribute('href').slice(1))}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const doubleClick = (event) => {
    const line = event.target.closest('[data-line]')?.dataset.line;
    if (line) onJump(Number(line));
  };

  return (
    <div className="preview" title="Double-click a paragraph to jump to its source">
      <article className="paper" ref={page} onClick={click} onDoubleClick={doubleClick} />
    </div>
  );
}
