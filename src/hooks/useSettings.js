import { useCallback, useState } from 'react';

const KEY = 'latex-editor:settings';
const DEFAULTS = { theme: 'system', split: 50, sidebar: true, auto: true, spellcheck: false, view: 'pdf', size: 14, project: null, open: {} };

const read = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return DEFAULTS; } };

export function useSettings() {
  const [settings, setSettings] = useState(read);
  const change = useCallback((next) => setSettings((old) => {
    const all = { ...old, ...(typeof next === 'function' ? next(old) : next) };
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* Private windows may refuse. The settings then last until the window closes. */ }
    return all;
  }), []);
  return [settings, change];
}
