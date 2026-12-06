import { useState } from "react";
import { Eye, SquareTerminal, Trash2, Workflow } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { NodeGlyph } from "@/components/canvas/partials/node-glyph";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import { TerminalDetailsDialog } from "@/components/drawers/canvas/terminal-details";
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
import {
  getTerminals,
  terminalAccentHex,
  terminalCommand,
  terminalDescription,
  terminalIsAgent,
  terminalKindLabel,
  terminalTitle,
  type CanvasTerminal,
} from "@/lib/terminals";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";

export function TerminalsPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading, updateSnapshot } = useCanvas(workspace.id);
  const { state } = useAgentsStore();
  const terminals = getTerminals(snapshot);
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<CanvasTerminal | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<CanvasTerminal | null>(null);

  const actionsFor = (terminal: CanvasTerminal): EntityCardAction[] => [
    {
      label: "Details",
      icon: Eye,
      onSelect: () => setDetailsTarget(terminal),
    },
    {
      label: "Open on canvas",
      icon: Workflow,
      onSelect: () => navigate(`/canvas?node=${terminal.id}`),
    },
    {
      label: terminalIsAgent(terminal) ? "Delete agent" : "Delete terminal",
      icon: Trash2,
      destructive: true,
      onSelect: () => setDeleteTarget(terminal),
    },
  ];

  const deleteTerminal = (terminal: CanvasTerminal) => {
    void terminalService.killByNode(terminal.id).catch(() => {});
    updateSnapshot((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => node.id !== terminal.id),
      edges: current.edges.filter(
        (edge) => edge.source !== terminal.id && edge.target !== terminal.id,
      ),
    }));
    setDeleteTarget(null);
  };

  return (
    <>
      <EntityListPage
        workspaceName={workspace.name}
        title="Terminals"
        description="Shells and agents placed on this workspace's canvas."
        count={terminals.length}
        loading={loading}
      >
        {terminals.length === 0 ? (
          <EmptyEntityState
            icon={<SquareTerminal className="size-6 text-muted-foreground" />}
            title="No terminals yet"
            description="Add a terminal on the canvas and it will show up here."
          />
        ) : (
          <EntityGrid>
            {terminals.map((terminal) => {
              const hex = terminalAccentHex(terminal);
              const summary = terminalDescription(terminal, state.providers, state.presets);
              const command = terminalCommand(terminal, state.providers);
              const tags = [terminal.data.model, terminal.data.agent].filter((tag): tag is string =>
                Boolean(tag),
              );
              const iconColor = nodeIconColor(hex);

              return (
                <EntityCard
                  key={terminal.id}
                  to={`/canvas?node=${terminal.id}`}
                  hex={hex}
                  icon={
                    <NodeGlyph
                      provider={terminal.data.provider}
                      kind={terminal.type}
                      icon={terminal.data.icon}
                      className="size-3.5 shrink-0"
                      style={{ color: iconColor }}
                    />
                  }
                  title={terminalTitle(terminal)}
                  actions={actionsFor(terminal)}
                  headerRight={
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                      {terminalKindLabel(terminal)}
                    </span>
                  }
                  footerLeft={
                    <span className="min-w-0 truncate font-mono text-[10px] text-muted-foreground">
                      {command}
                    </span>
                  }
                >
                  <div className="flex min-h-[3.5rem] flex-1 flex-col gap-2 px-4 py-3">
                    <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {summary}
                    </p>
                    {tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-border/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </EntityCard>
              );
            })}
          </EntityGrid>
        )}
      </EntityListPage>
      {detailsTarget ? (
        <TerminalDetailsDialog
          terminal={detailsTarget}
          open
          onOpenChange={(open) => {
            if (!open) setDetailsTarget(null);
          }}
          onOpenCanvas={() => {
            navigate(`/canvas?node=${detailsTarget.id}`);
            setDetailsTarget(null);
          }}
          onDelete={() => {
            setDeleteTarget(detailsTarget);
            setDetailsTarget(null);
          }}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteNodeDialog
          node={{ type: deleteTarget.type, data: deleteTarget.data }}
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          onConfirm={() => deleteTerminal(deleteTarget)}
        />
      ) : null}
    </>
  );
}
