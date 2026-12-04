import { StickyNote } from "lucide-react";

import { EmptyEntityState, EntityCard, EntityGrid, EntityListPage } from "@/components/entity-list";
import { useCanvas } from "@/hooks/use-canvas";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { nodeIconColor } from "@/lib/canvas";
import { formatWordCount, wordCount } from "@/lib/format";
import { getNotes, noteColorHex, noteContent, notePreview, noteTitle } from "@/lib/notes";

export function NotesPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading } = useCanvas(workspace.id);
  const notes = getNotes(snapshot);

  return (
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
                  <StickyNote className="size-3.5 shrink-0" style={{ color: nodeIconColor(hex) }} />
                }
                title={noteTitle(note)}
                footerLeft={
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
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
  );
}
