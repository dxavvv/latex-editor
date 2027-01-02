import { useEffect, useImperativeHandle, useRef } from 'react';
import { setDiagnostics } from '@codemirror/lint';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { snippet } from '@codemirror/autocomplete';
import { extensions, wrap } from './setup.js';

const spelling = (on) => EditorView.contentAttributes.of({ 'aria-label': 'LaTeX source', spellcheck: String(on), autocorrect: 'off', autocapitalize: 'off' });

/** One editor for all files. Each keeps its own history, selection and place while the project is open. */
export default function Editor({ ref, project, path, revision, text, problems, spellcheck, onChange, onCursor, read, actions }) {
  const host = useRef(null);
  const view = useRef(null);
  const states = useRef(new Map());
  const shown = useRef(null);
  const latest = useRef({});
  const frame = useRef(0);
  const spell = useRef(new Compartment());
  latest.current = { onChange, onCursor, read, actions, spellcheck };

  const fresh = (doc) => EditorState.create({
    doc,
    extensions: [
      extensions(() => latest.current.read(), () => latest.current.actions),
      spell.current.of(spelling(latest.current.spellcheck)),
      EditorView.domEventHandlers({
        paste(event) {
          const pictures = [...event.clipboardData.files];
          if (!pictures.length || event.clipboardData.getData('text/plain')) return false;
          latest.current.actions.addFiles(pictures, true);
          return true;
        },
        drop(event, view) {
          const files = [...event.dataTransfer.files];
          if (!files.length) return false;
          event.preventDefault();
          const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
          if (at !== null) view.dispatch({ selection: { anchor: at } });
          latest.current.actions.addFiles(files, true);
          return true;
        },
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) latest.current.onChange(shown.current, update.state.doc.toString());
        if (update.docChanged || update.selectionSet) {
          const { head } = update.state.selection.main;
          const line = update.state.doc.lineAt(head);
          latest.current.onCursor({ line: line.number, column: head - line.from + 1 });
        }
      }),
    ],
  });

  useEffect(() => {
    view.current = new EditorView({ parent: host.current, state: EditorState.create({}) });
    return () => view.current.destroy();
  }, []);

  useEffect(() => { states.current.clear(); shown.current = null; }, [project]);

  useEffect(() => {
    if (shown.current && shown.current !== path) states.current.set(shown.current, { state: view.current.state, top: view.current.scrollDOM.scrollTop });
    if (shown.current === path) {
      // The file was replaced from outside, for example from the history.
      const { doc } = view.current.state;
      if (doc.toString() !== text) view.current.dispatch({ changes: { from: 0, to: doc.length, insert: text } });
      return;
    }
    const kept = states.current.get(path);
    shown.current = path;
    const usable = kept && kept.state.doc.toString() === text;
    view.current.setState(usable ? kept.state : fresh(text));
    view.current.dispatch({ effects: spell.current.reconfigure(spelling(spellcheck)) });
    frame.current = requestAnimationFrame(() => { if (view.current) view.current.scrollDOM.scrollTop = usable ? kept.top : 0; });
  }, [path, project, revision]);

  useEffect(() => { view.current.dispatch({ effects: spell.current.reconfigure(spelling(spellcheck)) }); }, [spellcheck]);

  useEffect(() => {
    const { doc } = view.current.state;
    const list = problems.filter((p) => p.file === path && p.line && p.line <= doc.lines && p.severity !== 'box').map((p) => {
      const line = doc.line(p.line);
      const indent = line.text.length - line.text.trimStart().length;
      return { from: line.from + indent, to: line.to, severity: p.severity, message: p.hint ? `${p.message}\n${p.hint}` : p.message };
    });
    view.current.dispatch(setDiagnostics(view.current.state, list));
  }, [problems, path, project, revision]);

  useImperativeHandle(ref, () => ({
    goTo(number, { focus = true } = {}) {
      cancelAnimationFrame(frame.current);
      const { state } = view.current;
      const line = state.doc.line(Math.min(Math.max(1, number), state.doc.lines));
      view.current.dispatch({ selection: { anchor: line.from + line.text.length - line.text.trimStart().length }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) });
      if (focus) view.current.focus();
    },
    insert(template) {
      const { from, to } = view.current.state.selection.main;
      snippet(template)(view.current, null, from, to);
      view.current.focus();
    },
    write(text) { view.current.dispatch(view.current.state.replaceSelection(text)); view.current.focus(); },
    wrap(left, right) { wrap(left, right)(view.current); },
    run(command) { command(view.current); },
    focus() { view.current.focus(); },
    line: () => view.current.state.doc.lineAt(view.current.state.selection.main.head).number,
  }), []);

  return <div className="editor" ref={host} />;
}
