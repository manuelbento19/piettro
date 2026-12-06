import { useState } from "react";
import { FileText, StickyNote, Trash2, Workflow } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import {
  EmptyEntityState,
  EntityCard,
  EntityGrid,
  EntityListPage,
  type EntityCardAction,
} from "@/components/entity-list";
import { useCanvas } from "@/hooks/use-canvas";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { nodeIconColor } from "@/lib/canvas";
import { formatWordCount, wordCount } from "@/lib/format";
import {
  getNotes,
  noteColorHex,
  noteContent,
  notePreview,
  noteTitle,
  type CanvasNote,
} from "@/lib/notes";

export function NotesPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading, updateSnapshot } = useCanvas(workspace.id);
  const notes = getNotes(snapshot);
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<CanvasNote | null>(null);

  const actionsFor = (note: CanvasNote): EntityCardAction[] => [
    {
      label: "Open note",
      icon: FileText,
      onSelect: () => navigate(`/notes/${note.id}`),
    },
    {
      label: "Open on canvas",
      icon: Workflow,
      onSelect: () => navigate(`/canvas?node=${note.id}`),
    },
    {
      label: "Delete note",
      icon: Trash2,
      destructive: true,
      onSelect: () => setDeleteTarget(note),
    },
  ];

  const deleteNote = (note: CanvasNote) => {
    updateSnapshot((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => node.id !== note.id),
      edges: current.edges.filter((edge) => edge.source !== note.id && edge.target !== note.id),
    }));
    setDeleteTarget(null);
  };

  return (
    <>
      <EntityListPage
        workspaceName={workspace.name}
        title="Notes"
        description="Everything you captured on the canvas, in one place."
        count={notes.length}
        loading={loading}
      >
        {notes.length === 0 ? (
          <EmptyEntityState
            icon={<StickyNote className="size-6 text-muted-foreground" />}
            title="No notes yet"
            description="Drop a note on the canvas and it will show up here."
          />
        ) : (
          <EntityGrid>
            {notes.map((note) => {
              const preview = notePreview(note, 200);
              const hex = noteColorHex(note.data.color);
              const words = wordCount(noteContent(note.data));

              return (
                <EntityCard
                  key={note.id}
                  to={`/notes/${note.id}`}
                  hex={hex}
                  icon={
                    <StickyNote
                      className="size-3.5 shrink-0"
                      style={{ color: nodeIconColor(hex) }}
                    />
                  }
                  title={noteTitle(note)}
                  actions={actionsFor(note)}
                  footerLeft={
                    <span className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                      {formatWordCount(words)}
                    </span>
                  }
                >
                  <p className="line-clamp-3 min-h-[4.25rem] flex-1 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                    {preview || "Empty note"}
                  </p>
                </EntityCard>
              );
            })}
          </EntityGrid>
        )}
      </EntityListPage>
      {deleteTarget ? (
        <DeleteNodeDialog
          node={{ type: "note", data: deleteTarget.data }}
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          onConfirm={() => deleteNote(deleteTarget)}
        />
      ) : null}
    </>
  );
}
