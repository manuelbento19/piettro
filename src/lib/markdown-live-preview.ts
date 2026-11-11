import { syntaxTree } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

const HEADING_CLASSES: Record<string, string> = {
  ATXHeading1: "cm-md-h1",
  ATXHeading2: "cm-md-h2",
  ATXHeading3: "cm-md-h3",
  ATXHeading4: "cm-md-h4",
  ATXHeading5: "cm-md-h5",
  ATXHeading6: "cm-md-h6",
  SetextHeading1: "cm-md-h1",
  SetextHeading2: "cm-md-h2",
};

const MARK_CLASSES: Record<string, string> = {
  StrongEmphasis: "cm-md-strong",
  Emphasis: "cm-md-em",
  Strikethrough: "cm-md-strike",
  InlineCode: "cm-md-inline-code",
  Link: "cm-md-link",
  Image: "cm-md-link",
};

const HIDDEN_MARKERS = new Set([
  "HeaderMark",
  "QuoteMark",
  "LinkMark",
  "URL",
  "LinkTitle",
  "EmphasisMark",
  "StrikethroughMark",
  "CodeMark",
  "CodeInfo",
]);

const MARKER_CLASS = "cm-md-marker";
const HIDDEN_MARKER_CLASS = "cm-md-marker-hidden";

function eachLine(
  state: EditorState,
  from: number,
  to: number,
  callback: (line: { from: number }) => void,
) {
  let line = state.doc.lineAt(from);
  const lastLine = state.doc.lineAt(to);

  while (true) {
    callback(line);
    if (line.number >= lastLine.number) return;
    line = state.doc.line(line.number + 1);
  }
}

function hideTrailingSpace(state: EditorState, to: number) {
  return state.doc.sliceString(to, Math.min(to + 1, state.doc.length)) === " " ? to + 1 : to;
}

export function markdownDecorations(
  state: EditorState,
  tree: ReturnType<typeof syntaxTree> = syntaxTree(state),
): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  const lineClasses = new Map<number, Set<string>>();
  const activeLine = state.doc.lineAt(state.selection.main.head).from;

  const addLineClass = (position: number, className: string) => {
    const classes = lineClasses.get(position) ?? new Set<string>();
    classes.add(className);
    lineClasses.set(position, classes);
  };

  const addMark = (from: number, to: number, className: string) => {
    if (from < to) decorations.push(Decoration.mark({ class: className }).range(from, to));
  };

  tree.iterate({
    enter(node) {
      const headingClass = HEADING_CLASSES[node.name];
      if (headingClass) {
        addLineClass(state.doc.lineAt(node.from).from, headingClass);
        return;
      }

      if (node.name === "Blockquote") {
        eachLine(state, node.from, node.to, (line) => addLineClass(line.from, "cm-md-quote"));
        return;
      }

      if (node.name === "FencedCode") {
        eachLine(state, node.from, node.to, (line) => addLineClass(line.from, "cm-md-code-block"));
        return;
      }

      if (node.name === "CodeText") {
        addMark(node.from, node.to, "cm-md-code-text");
        return;
      }

      const markClass = MARK_CLASSES[node.name];
      if (markClass) {
        addMark(node.from, node.to, markClass);
        return;
      }

      if (node.name === "ListMark") {
        addMark(node.from, node.to, "cm-md-list-mark");
        return;
      }

      if (!HIDDEN_MARKERS.has(node.name)) return;

      const line = state.doc.lineAt(node.from);
      if (line.from === activeLine) {
        addMark(node.from, node.to, MARKER_CLASS);
        return;
      }

      const from = node.from;
      const to =
        node.name === "HeaderMark" || node.name === "QuoteMark"
          ? hideTrailingSpace(state, node.to)
          : node.to;

      if (from < to) {
        decorations.push(Decoration.replace({ class: HIDDEN_MARKER_CLASS }).range(from, to));
      }
    },
  });

  for (const [position, classes] of lineClasses) {
    decorations.push(Decoration.line({ class: Array.from(classes).join(" ") }).range(position));
  }

  return Decoration.set(decorations, true);
}

const livePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = markdownDecorations(view.state);
    }

    update(update: ViewUpdate) {
      const tree = syntaxTree(update.state);
      if (update.docChanged || update.selectionSet || tree !== syntaxTree(update.startState)) {
        this.decorations = markdownDecorations(update.state, tree);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

export const markdownLivePreview = livePreviewPlugin;

export const markdownEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "transparent",
    color: "var(--foreground)",
  },
  ".cm-scroller": {
    fontFamily: "inherit",
    lineHeight: "1.6",
  },
  ".cm-content": {
    padding: "0.75rem",
    caretColor: "var(--foreground)",
  },
  ".cm-line": {
    padding: "0 0.125rem",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--foreground)",
  },
  ".cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "color-mix(in oklab, var(--primary) 28%, transparent)",
  },
  ".cm-placeholder": {
    color: "var(--muted-foreground)",
  },
});
