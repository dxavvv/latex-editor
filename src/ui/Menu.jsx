import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

/** A button with a list below it. Choosing something, a click elsewhere or Escape closes the list. */
export default function Menu({ icon, label, text, children }) {
  const menu = useRef(null);
  useEffect(() => {
    const outside = (event) => { if (!menu.current.contains(event.target)) menu.current.open = false; };
    const escape = (event) => { if (event.key === 'Escape' && menu.current.open) { menu.current.open = false; menu.current.firstChild.focus(); } };
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape); };
  }, []);
  return (
    <details className="menu" ref={menu}>
      <summary title={label} aria-label={label}><Icon name={icon} />{text && <span>{text}</span>}</summary>
      <div className="list" onClick={(event) => { if (event.target.closest('button')) menu.current.open = false; }}>{children}</div>
    </details>
  );
}
