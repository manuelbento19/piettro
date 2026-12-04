import { ArrowLeft, FileText, LoaderCircle, StickyNote, Trash2, Workflow } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cn } from "cn";

import { LazyMarkdownEditor } from "@/components/lazy-markdown-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { NOTE_COLORS, NOTE_COLOR_CLASSES } from "@/constants/canvas";
import { useCanvas } from "@/hooks/use-canvas";
import { useDebouncedCallback } from "@/hooks/use-debounce";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import {
  type CanvasNote,
  getNote,
  noteColorClass,
  noteColorHex,
  noteContent,
  noteTitle,
} from "@/lib/notes";
import type { CanvasNodeData, CanvasSnapshot } from "@/types/canvas";

export function NoteDetailPage() {
  const { noteId } = useParams();
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading, updateSnapshot } = useCanvas(workspace.id);
  const note = noteId ? getNote(snapshot, noteId) : null;

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!note) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl border bg-muted/60">
          <StickyNote className="size-6 text-muted-foreground" />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <p className="text-sm font-medium">Note not found</p>
          <p className="text-xs text-muted-foreground">It may have been deleted from the canvas.</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/notes">
            <ArrowLeft />
            Back to notes
          </Link>
        </Button>
      </div>
    );
  }

  return <NoteDetailContent key={note.id} note={note} updateSnapshot={updateSnapshot} />;
}

function NoteDetailContent({
  note,
  updateSnapshot,
}: {
  note: CanvasNote;
  updateSnapshot: (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => void;
}) {
  const navigate = useNavigate();
  const [content, setContent] = useState(noteContent(note.data));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const color = (note.data.color as string) ?? "slate";
  const hex = noteColorHex(note.data.color);
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;

  const updateNote = useCallback(
    (patch: Partial<CanvasNodeData>) => {
      updateSnapshot((current) => ({
        ...current,
        nodes: current.nodes.map((node) =>
          node.id === note.id ? { ...node, data: { ...node.data, ...patch } } : node,
        ),
      }));
    },
    [note.id, updateSnapshot],
  );

  const persistContent = useDebouncedCallback(
    (value: unknown) => updateNote({ content: String(value) }),
    400,
  );

  const deleteNote = () => {
    updateSnapshot((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => node.id !== note.id),
      edges: current.edges.filter((edge) => edge.source !== note.id && edge.target !== note.id),
    }));
    navigate("/notes");
  };

  return (
    <div className="h-full w-full overflow-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8 md:px-10 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2 text-muted-foreground hover:text-foreground"
          >
            <Link to="/notes">
              <ArrowLeft />
              All notes
            </Link>
          </Button>
          <div className="flex items-center gap-1">
            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 />
                  Delete
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete note?</DialogTitle>
                  <DialogDescription>
                    “{noteTitle(note)}” will be permanently removed from the canvas.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost">Cancel</Button>
                  </DialogClose>
                  <Button variant="destructive" onClick={deleteNote}>
                    <Trash2 />
                    Delete note
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button asChild variant="outline" size="sm">
              <Link to={`/canvas?node=${note.id}`}>
                <Workflow />
                Open on canvas
              </Link>
            </Button>
          </div>
        </div>

        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              <span className={cn("size-2 rounded-full", noteColorClass(note.data.color))} />
              Note
            </span>
            <div className="flex items-center gap-0.5">
              {NOTE_COLORS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={`Set color ${key}`}
                  title={key}
                  onClick={() => updateNote({ color: key })}
                  className="flex size-6 items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span
                    className={cn(
                      "size-4 rounded-full border border-black/10 dark:border-white/10",
                      NOTE_COLOR_CLASSES[key],
                      color === key && "ring-2 ring-foreground/40 ring-offset-2 ring-offset-canvas",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
          <input
            value={note.data.title ?? ""}
            onChange={(event) => updateNote({ title: event.target.value })}
            placeholder="Untitled note"
            aria-label="Note title"
            className="-mx-2 w-[calc(100%_+_1rem)] rounded-md bg-transparent px-2 py-0.5 text-2xl font-semibold tracking-tight outline-none transition-colors placeholder:text-muted-foreground/60 hover:bg-muted/40 focus:bg-muted/40"
          />
        </header>

        <div
          className="relative overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_24px_48px_-40px_rgba(0,0,0,0.65)]"
          style={{ backgroundColor: `color-mix(in oklab, ${hex} 6%, var(--card))` }}
        >
          <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: hex }} />
          <div
            className="flex items-center gap-2 border-b border-border/70 px-4 py-2"
            style={{ backgroundColor: `color-mix(in oklab, ${hex} 18%, var(--card))` }}
          >
            <FileText
              className="size-3.5"
              style={{ color: `color-mix(in oklab, ${hex} 75%, var(--foreground))` }}
            />
            <span className="text-xs font-medium text-muted-foreground">Markdown</span>
            <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {words} {words === 1 ? "word" : "words"}
            </span>
          </div>
          <div className="h-[62vh] min-h-[22rem]">
            <LazyMarkdownEditor
              value={content}
              onChange={(value) => {
                setContent(value);
                persistContent(value);
              }}
              onBlur={(value) => updateNote({ content: value })}
              className="markdown-editor--document h-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
