import { ArrowUpRight, LoaderCircle, StickyNote, Workflow } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useCanvas } from "@/hooks/use-canvas";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { getNotes, noteColorHex, noteContent, notePreview, noteTitle } from "@/lib/notes";

export function NotesPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading } = useCanvas(workspace.id);
  const notes = getNotes(snapshot);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-8 md:px-10 md:py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="truncate text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {workspace.name}
            </span>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
              <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {notes.length}
              </span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              Everything you captured on the canvas, in one place.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/canvas">
              <Workflow />
              Open canvas
            </Link>
          </Button>
        </header>

        {notes.length === 0 ? (
          <EmptyNotes />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {notes.map((note) => {
              const preview = notePreview(note, 200);
              const hex = noteColorHex(note.data.color);
              const body = noteContent(note.data).trim();
              const words = body ? body.split(/\s+/).length : 0;

              return (
                <Link
                  key={note.id}
                  to={`/notes/${note.id}`}
                  className="group relative flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card transition-all outline-none hover:-translate-y-0.5 hover:border-border hover:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.65)] focus-visible:ring-2 focus-visible:ring-ring/50"
                  style={{ backgroundColor: `color-mix(in oklab, ${hex} 6%, var(--card))` }}
                >
                  <span
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ backgroundColor: hex }}
                  />
                  <div
                    className="flex h-9 items-center gap-2 border-b border-border/70 px-4"
                    style={{ backgroundColor: `color-mix(in oklab, ${hex} 18%, var(--card))` }}
                  >
                    <StickyNote
                      className="size-3.5 shrink-0"
                      style={{ color: `color-mix(in oklab, ${hex} 75%, var(--foreground))` }}
                    />
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">{noteTitle(note)}</p>
                  </div>
                  <p className="line-clamp-3 min-h-[4.25rem] flex-1 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                    {preview || "Empty note"}
                  </p>
                  <div className="flex h-7 items-center justify-between gap-2 border-t border-border/70 px-4">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      {words} {words === 1 ? "word" : "words"}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                      Open
                      <ArrowUpRight className="size-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyNotes() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border bg-muted/60">
        <StickyNote className="size-6 text-muted-foreground" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium">No notes yet</p>
        <p className="text-xs text-muted-foreground">
          Drop a note on the canvas and it will show up here.
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link to="/canvas">
          <Workflow />
          Open canvas
        </Link>
      </Button>
    </div>
  );
}
