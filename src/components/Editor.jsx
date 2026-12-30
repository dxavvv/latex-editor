import { forwardRef, useImperativeHandle, useRef } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { StreamLanguage } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';

const extensions = [
  StreamLanguage.define(stex),
  EditorView.lineWrapping,
  EditorView.contentAttributes.of({ 'aria-label': 'LaTeX source', spellcheck: 'false' }),
];

const Editor = forwardRef(function Editor({ code, onChange, dark }, ref) {
  const view = useRef(null);

  useImperativeHandle(ref, () => ({
    goToLine(number) {
      const current = view.current;
      if (!current) return;
      const line = current.state.doc.line(Math.min(Math.max(1, number), current.state.doc.lines));
      current.dispatch({ selection: { anchor: line.from, head: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) });
      current.focus();
    },
  }), []);

  return (
    <CodeMirror
      className="editor"
      value={code}
      onChange={onChange}
      onCreateEditor={(created) => { view.current = created; }}
      extensions={extensions}
      theme={dark ? 'dark' : 'light'}
      height="100%"
    />
  );
});

export default Editor;
