import { ArrowLeft, StickyNote } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { cn } from "cn";

import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { getNote, noteColorClass, noteTitle } from "@/lib/notes";
import { getSnapshot, useCanvasStore } from "@/stores/canvas";

export function NoteDetailPage() {
  const { noteId } = useParams();
  const { workspace } = useWorkspaceOutlet();
  const { state } = useCanvasStore();
  const snapshot = getSnapshot(state, workspace.id);
  const note = noteId ? getNote(snapshot, noteId) : null;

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

  const content = note.data.content ?? note.data.text ?? "";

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
        <div className="rounded-lg border bg-card p-4 text-sm whitespace-pre-wrap">
          {content || <span className="text-muted-foreground">Empty note.</span>}
        </div>
        <Link to="/canvas" className="text-xs text-muted-foreground hover:text-foreground">
          Open on canvas →
        </Link>
      </div>
    </div>
  );
}
