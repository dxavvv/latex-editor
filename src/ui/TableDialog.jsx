import { useState } from 'react';
import { tableSource } from '../project/table.js';
import Dialog from './Dialog.jsx';

export default function TableDialog({ booktabs, onInsert, onClose }) {
  const [form, setForm] = useState({ text: '', rows: 3, columns: 3, lines: booktabs ? 'booktabs' : 'grid' });
  const set = (name) => (event) => setForm({ ...form, [name]: event.target.type === 'number' ? Math.min(100, Math.max(1, Number(event.target.value))) : event.target.value });
  return (
    <Dialog title="Insert a table" onClose={onClose}>
      <form className="form" onSubmit={(event) => { event.preventDefault(); onClose(); onInsert(tableSource(form)); }}>
        <label>Cells copied from a spreadsheet (optional)<textarea rows="6" value={form.text} onChange={set('text')} spellCheck="false" /></label>
        <div className="bar">
          <label>Rows <input type="number" value={form.rows} disabled={!!form.text.trim()} onChange={set('rows')} /></label>
          <label>Columns <input type="number" value={form.columns} disabled={!!form.text.trim()} onChange={set('columns')} /></label>
          <label>Lines <select value={form.lines} onChange={set('lines')}><option value="booktabs">Above, below and under the heading (booktabs)</option><option value="grid">Around every cell</option><option value="none">None</option></select></label>
        </div>
        {form.lines === 'booktabs' && !booktabs && <p className="muted">Needs \usepackage{'{booktabs}'} in the preamble.</p>}
        <div className="bar"><button className="primary">Insert</button></div>
      </form>
    </Dialog>
  );
}
