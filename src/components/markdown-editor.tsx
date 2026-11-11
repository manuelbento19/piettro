import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorSelection } from "@codemirror/state";
import { EditorView, drawSelection, keymap, placeholder } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { cn } from "cn";

import { markdownEditorTheme, markdownLivePreview } from "@/lib/markdown-live-preview";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  onBlur?: (value: string) => void;
};

function toggleWrap(marker: string) {
  return (view: EditorView) => {
    const { state } = view;
    const transaction = state.changeByRange((range) => {
      const selected = state.sliceDoc(range.from, range.to);
      const before = state.sliceDoc(Math.max(0, range.from - marker.length), range.from);
      const after = state.sliceDoc(range.to, Math.min(state.doc.length, range.to + marker.length));

      if (before === marker && after === marker) {
        return {
          changes: {
            from: range.from - marker.length,
            to: range.to + marker.length,
            insert: selected,
          },
          range: EditorSelection.range(range.from - marker.length, range.to - marker.length),
        };
      }

      return {
        changes: { from: range.from, to: range.to, insert: `${marker}${selected}${marker}` },
        range: EditorSelection.range(range.from + marker.length, range.to + marker.length),
      };
    });

    view.dispatch(transaction);
    return true;
  };
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder: placeholderText = "Write a note... (markdown supported)",
  className,
  autoFocus,
  onBlur,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValue = useRef(value);
  const initialPlaceholder = useRef(placeholderText);
  const lastValue = useRef(value);
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onBlurRef.current = onBlur;
  }, [onBlur]);

  useEffect(() => {
    if (!hostRef.current) return;

    const view = new EditorView({
      doc: initialValue.current,
      parent: hostRef.current,
      extensions: [
        markdown({ base: markdownLanguage }),
        markdownLivePreview,
        markdownEditorTheme,
        EditorView.lineWrapping,
        drawSelection(),
        history(),
        keymap.of([
          { key: "Mod-b", run: toggleWrap("**") },
          { key: "Mod-i", run: toggleWrap("*") },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        placeholder(initialPlaceholder.current),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          const next = update.state.doc.toString();
          if (next === lastValue.current) return;
          lastValue.current = next;
          onChangeRef.current(next);
        }),
        EditorView.domEventHandlers({
          blur: (_event, currentView) => {
            onBlurRef.current?.(currentView.state.doc.toString());
            return false;
          },
        }),
      ],
    });

    viewRef.current = view;

    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, []);

  useEffect(() => {
    if (autoFocus) viewRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || value === lastValue.current) return;

    const current = view.state.doc.toString();
    if (value === current) {
      lastValue.current = value;
      return;
    }

    lastValue.current = value;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
  }, [value]);

  return <div ref={hostRef} className={cn("markdown-editor", className)} />;
}
