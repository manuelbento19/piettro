import { ArrowLeft, StickyNote } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { cn } from "cn";

import { MarkdownEditor } from "@/components/markdown-editor";
import { useCanvas } from "@/hooks/use-canvas";
import { useDebouncedCallback } from "@/hooks/use-debounce";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { type CanvasNote, getNote, noteColorClass, noteTitle } from "@/lib/notes";
import type { CanvasSnapshot } from "@/types/canvas";

export function NoteDetailPage() {
  const { noteId } = useParams();
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading, save } = useCanvas(workspace.id);
  const note = noteId ? getNote(snapshot, noteId) : null;

  if (loading) return null;

  if (!note) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl border bg-muted">
          <StickyNote className="size-6 text-muted-foreground" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">Note not found</p>
          <p className="text-xs text-muted-foreground">It may have been deleted from the canvas.</p>
        </div>
        <Link to="/notes" className="text-xs text-muted-foreground underline hover:text-foreground">
          Back to notes
        </Link>
      </div>
    );
  }

  return <NoteDetailContent key={note.id} note={note} snapshot={snapshot} save={save} />;
}

function NoteDetailContent({
  note,
  snapshot,
  save,
}: {
  note: CanvasNote;
  snapshot: CanvasSnapshot;
  save: (snapshot: CanvasSnapshot) => Promise<void>;
}) {
  const [content, setContent] = useState(note.data.content ?? note.data.text ?? "");
  const snapshotRef = useRef(snapshot);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const saveContent = useCallback(
    (value: string) => {
      const current = snapshotRef.current;
      if (!current.nodes.some((node) => node.id === note.id)) return;
      const next: CanvasSnapshot = {
        ...current,
        nodes: current.nodes.map((node) =>
          node.id === note.id
            ? { ...node, data: { ...node.data, content: value, text: value } }
            : node,
        ),
      };
      void save(next);
    },
    [note.id, save],
  );

  const persistContent = useDebouncedCallback((value: unknown) => saveContent(String(value)), 400);

  return (
    <div className="h-full w-full overflow-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
        <Link
          to="/notes"
          className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Notes
        </Link>
        <div className="flex items-center gap-2">
          <span className={cn("size-2.5 shrink-0 rounded-full", noteColorClass(note.data.color))} />
          <h1 className="text-lg font-semibold">{noteTitle(note)}</h1>
        </div>
        <div className="h-[60vh] min-h-80 overflow-hidden rounded-lg border bg-card">
          <MarkdownEditor
            value={content}
            onChange={(value) => {
              setContent(value);
              persistContent(value);
            }}
            onBlur={saveContent}
            className="h-full"
          />
        </div>
        <Link
          to={`/canvas?node=${note.id}`}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Open on canvas →
        </Link>
      </div>
    </div>
  );
}
