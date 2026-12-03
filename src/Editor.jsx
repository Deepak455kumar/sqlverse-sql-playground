import { useEffect, useRef } from 'react';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { PostgreSQL, sql } from '@codemirror/lang-sql';
import { tags } from '@lezer/highlight';
import { Annotation, Compartment, EditorSelection, EditorState } from '@codemirror/state';
import { Decoration, drawSelection, EditorView, highlightActiveLineGutter, keymap, lineNumbers, ViewPlugin } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands';
import { TABLES } from './data.js';

const externalChange = Annotation.define();
const keywordStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: '#ffbf00', fontWeight: '700' },
  { tag: [tags.string, tags.special(tags.string)], color: '#8ce8a8' },
  { tag: [tags.number, tags.bool, tags.null], color: '#ffae6c' },
  { tag: tags.comment, color: '#829db5', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.standard(tags.name)], color: '#ffc132', fontWeight: '650' },
  { tag: tags.typeName, color: '#81d9fe' },
]);

const tableMark = Decoration.mark({ class: 'cm-sql-table' });
const functionMark = Decoration.mark({ class: 'cm-sql-function' });
function semanticMarks(view) {
  const ranges = [];
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({ from, to, enter(node) {
      if (!['Identifier', 'Builtin'].includes(node.name)) return;
      const token = view.state.sliceDoc(node.from, node.to).toLowerCase();
      if (TABLES.includes(token)) ranges.push(tableMark.range(node.from, node.to));
      else if (/^\s*\(/.test(view.state.sliceDoc(node.to, node.to + 24))) ranges.push(functionMark.range(node.from, node.to));
    } });
  }
  return Decoration.set(ranges, true);
}
const databaseMarks = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = semanticMarks(view); }
  update(update) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
      this.decorations = semanticMarks(update.view);
    }
  }
}, { decorations: (instance) => instance.decorations });

export default function Editor({ value, onChange, onRun, editorRef, wrap, fontSize, tall, label }) {
  const mount = useRef(null);
  const callbacks = useRef({ onChange, onRun });
  callbacks.current = { onChange, onRun };
  const wrapConfig = useRef(new Compartment());

  useEffect(() => {
    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(), highlightActiveLineGutter(), drawSelection(), history(), indentOnInput(), bracketMatching(),
          sql({ dialect: PostgreSQL, upperCaseKeywords: true }),
          syntaxHighlighting(keywordStyle), databaseMarks,
          keymap.of([
            { key: 'Mod-Enter', run: () => { callbacks.current.onRun(); return true; } },
            ...defaultKeymap, ...historyKeymap, indentWithTab,
          ]),
          wrapConfig.current.of(wrap ? EditorView.lineWrapping : []),
          EditorView.contentAttributes.of({ 'aria-label': label, 'aria-description': 'Run with Control or Command plus Enter. To leave the editor after Tab indentation, press Escape then Tab.', spellcheck: 'false' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((transaction) => transaction.annotation(externalChange))) {
              callbacks.current.onChange(update.state.doc.toString());
            }
          }),
        ],
      }),
      parent: mount.current,
    });
    editorRef.current = {
      view,
      insert(identifier) {
        const { from, to } = view.state.selection.main;
        view.dispatch({ changes: { from, to, insert: identifier }, selection: EditorSelection.cursor(from + identifier.length) });
        view.focus();
      },
    };
    return () => {
      editorRef.current = null;
      view.destroy();
    };
    // A new buffer owns its own selection and history. Live props sync below.
  }, [editorRef, label]);

  useEffect(() => {
    const view = editorRef.current?.view;
    if (view && view.state.doc.toString() !== value) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: [externalChange.of(true), isolateHistory.of('full')],
      });
    }
  }, [editorRef, value]);

  useEffect(() => {
    editorRef.current?.view.dispatch({ effects: wrapConfig.current.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [editorRef, wrap]);

  return <div className={'editor-host' + (tall ? ' editor-tall' : '')} style={{ '--editor-font': fontSize + 'px' }} ref={mount} />;
}
