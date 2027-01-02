import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

export default function Dialog({ title, onClose, wide, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const before = document.activeElement;
    element.showModal();
    element.querySelector('input[type=search], textarea')?.focus();
    return () => { element.close(); before?.focus?.(); };
  }, []);
  return (
    <dialog ref={dialog} className={wide ? 'wide' : ''} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }} onPointerDown={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="sheet">
        <header><h2>{title}</h2><button className="plain" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
