import { ArrowUpRight, Bot, LoaderCircle, SquareTerminal, Workflow } from "lucide-react";
import { Link } from "react-router-dom";

import { AgentIcon } from "@/components/agents/agent-icon";
import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { Button } from "@/components/ui/button";
import { DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { useCanvas } from "@/hooks/use-canvas";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import {
  getTerminals,
  terminalAccentHex,
  terminalCommand,
  terminalDescription,
  terminalKindLabel,
  terminalTitle,
} from "@/lib/terminals";
import { useAgentsStore } from "@/stores/agents";

export function TerminalsPage() {
  const { workspace } = useWorkspaceOutlet();
  const { snapshot, loading } = useCanvas(workspace.id);
  const { state } = useAgentsStore();
  const terminals = getTerminals(snapshot);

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
              <h1 className="text-2xl font-semibold tracking-tight">Terminals</h1>
              <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {terminals.length}
              </span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              Shells and agents placed on this workspace's canvas.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/canvas">
              <Workflow />
              Open canvas
            </Link>
          </Button>
        </header>

        {terminals.length === 0 ? (
          <EmptyTerminals />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {terminals.map((terminal) => {
              const hex = terminalAccentHex(terminal);
              const summary = terminalDescription(terminal, state.providers, state.presets);
              const command = terminalCommand(terminal, state.providers);
              const tags = [terminal.data.model, terminal.data.agent].filter((tag): tag is string =>
                Boolean(tag),
              );
              const iconColor = `color-mix(in oklab, ${hex} 75%, var(--foreground))`;

              return (
                <Link
                  key={terminal.id}
                  to={`/canvas?node=${terminal.id}`}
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
                    {terminal.data.provider ? (
                      <AgentIcon
                        provider={terminal.data.provider}
                        className="size-3.5 shrink-0"
                        style={{ color: iconColor }}
                      />
                    ) : terminal.type === "agent" ? (
                      <Bot className="size-3.5 shrink-0" style={{ color: iconColor }} />
                    ) : (
                      <WorkspaceGlyph
                        icon={terminal.data.icon ?? DEFAULT_WORKSPACE_ICON}
                        className="size-3.5 shrink-0"
                        style={{ color: iconColor }}
                      />
                    )}
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">
                      {terminalTitle(terminal)}
                    </p>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                      {terminalKindLabel(terminal)}
                    </span>
                  </div>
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
                  <div className="flex h-7 items-center justify-between gap-2 border-t border-border/70 px-4">
                    <span className="min-w-0 truncate font-mono text-[10px] text-muted-foreground">
                      {command}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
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

function EmptyTerminals() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border bg-muted/60">
        <SquareTerminal className="size-6 text-muted-foreground" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium">No terminals yet</p>
        <p className="text-xs text-muted-foreground">
          Add a terminal on the canvas and it will show up here.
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
