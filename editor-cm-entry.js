import { EditorView, basicSetup } from "codemirror";
import { EditorState, Compartment } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { bracketMatching } from "@codemirror/language";

const sepiaTheme = EditorView.theme({
  "&": { backgroundColor: "#f4ecd8", color: "#433422" },
  ".cm-gutters": { backgroundColor: "#efe3c8", color: "#9a8560", border: "none" },
  ".cm-activeLine": { backgroundColor: "#ecdfc2" },
  ".cm-activeLineGutter": { backgroundColor: "#ecdfc2" },
}, { dark: false });
const lightTheme = EditorView.theme({
  "&": { backgroundColor: "#ffffff", color: "#1a1a2e" },
  ".cm-gutters": { backgroundColor: "#f1f3f5", color: "#999", border: "none" },
  ".cm-activeLine": { backgroundColor: "#f4f6fb" },
  ".cm-activeLineGutter": { backgroundColor: "#f4f6fb" },
}, { dark: false });
const baseTheme = EditorView.theme({
  "&": { height: "100%", fontSize: "13.5px" },
  ".cm-scroller": { fontFamily: 'Consolas,"JetBrains Mono","Microsoft YaHei",monospace', lineHeight: "1.65", overflow: "auto" },
  ".cm-content": { padding: "16px 8px" },
  "&.cm-focused": { outline: "none" },
});

window.CMEditor = {
  create(parent, opts) {
    const themeComp = new Compartment();
    const themeFor = (name) => name === "dark" ? oneDark : name === "sepia" ? sepiaTheme : lightTheme;
    let suppress = false;
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: opts.doc || "",
        extensions: [
          basicSetup,
          markdown(),
          bracketMatching(),
          keymap.of([indentWithTab]),
          baseTheme,
          themeComp.of(themeFor(opts.theme || "dark")),
          EditorView.lineWrapping,
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !suppress && opts.onChange) opts.onChange();
            if ((u.selectionSet || u.docChanged) && opts.onCursor) opts.onCursor();
          }),
          EditorView.domEventHandlers({
            paste: (e) => (opts.onPaste ? opts.onPaste(e) : false),
            drop: (e) => (opts.onDrop ? opts.onDrop(e) : false),
            scroll: () => { if (opts.onScroll) opts.onScroll(); },
          }),
        ],
      }),
    });
    return {
      view,
      getValue: () => view.state.doc.toString(),
      setValue: (v) => {
        suppress = true;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
        suppress = false;
      },
      getSelection: () => {
        const s = view.state.selection.main;
        return { start: Math.min(s.anchor, s.head), end: Math.max(s.anchor, s.head) };
      },
      setSelection: (a, b) => view.dispatch({ selection: { anchor: a, head: b === undefined ? a : b } }),
      replaceRange: (text, from, to) => {
        view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
      },
      focus: () => view.focus(),
      setTheme: (name) => view.dispatch({ effects: themeComp.reconfigure(themeFor(name)) }),
      scrollDOM: view.scrollDOM,
    };
  },
};
