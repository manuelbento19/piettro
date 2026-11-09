import { StickyNote } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "cn";

import { useCanvas } from "@/hooks/use-canvas";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { getNotes, noteColorClass, notePreview, noteTitle } from "@/lib/notes";

export function NotesPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading } = useCanvas(workspace.id);
  const notes = getNotes(snapshot);

  if (loading) return null;

  if (notes.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl border bg-muted">
          <StickyNote className="size-6 text-muted-foreground" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">No notes yet</p>
          <p className="text-xs text-muted-foreground">
            Add a note from the canvas to see it here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-2 p-6">
        <div className="mb-2">
          <p className="text-sm font-medium">Notes</p>
          <p className="text-xs text-muted-foreground">
            {notes.length} {notes.length === 1 ? "note" : "notes"} in {workspace.name}
          </p>
        </div>
        {notes.map((note) => {
          const preview = notePreview(note);

          return (
            <Link
              key={note.id}
              to={`/notes/${note.id}`}
              className="flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-accent"
            >
              <span
                className={cn("mt-1 size-2 shrink-0 rounded-full", noteColorClass(note.data.color))}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{noteTitle(note)}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {preview || "Empty note"}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
