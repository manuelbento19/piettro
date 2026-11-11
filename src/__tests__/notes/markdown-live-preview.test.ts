import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";

import { markdownDecorations } from "@/lib/markdown-live-preview";

function editorState(doc: string, anchor = 0) {
  return EditorState.create({
    doc,
    selection: { anchor },
    extensions: [markdown({ base: markdownLanguage })],
  });
}

function decorationClasses(state: EditorState): string[] {
  const classes: string[] = [];
  const tree = ensureSyntaxTree(state, state.doc.length, 1000) ?? syntaxTree(state);
  markdownDecorations(state, tree).between(0, state.doc.length, (_from, _to, value) => {
    const className = value.spec.class;
    if (typeof className === "string") classes.push(className);
  });
  return classes;
}

describe("markdown live preview", () => {
  it("styles headings, emphasis, quotes and code blocks", () => {
    const state = editorState(
      "# Title\n\nSome **bold** text.\n\n> quote\n\n```ts\nconst x = 1;\n```",
    );
    const classes = decorationClasses(state);

    expect(classes).toContain("cm-md-h1");
    expect(classes).toContain("cm-md-strong");
    expect(classes).toContain("cm-md-quote");
    expect(classes).toContain("cm-md-code-block");
  });

  it("hides markdown markers outside the active line", () => {
    const state = editorState("# Title\n\nSome **bold** text.");
    const classes = decorationClasses(state);

    expect(classes).toContain("cm-md-marker");
    expect(classes).toContain("cm-md-marker-hidden");
  });

  it("reveals markers on the line being edited", () => {
    const state = editorState("Some **bold** text.", 7);
    const classes = decorationClasses(state);

    expect(classes).toContain("cm-md-marker");
    expect(classes).not.toContain("cm-md-marker-hidden");
  });
});
