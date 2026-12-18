import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { cn } from "cn";

import { useWorkspacePath } from "@/hooks/workspace/use-workspace-path";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { TerminalDetailsDialog } from "@/components/drawers/canvas/terminal-details";
import { useWorkspaceOutlet } from "@/hooks/workspace/use-workspace-outlet";
import { presetAppliesTo, sessionSummary } from "@/lib/agents";
import { canvasNodeKind, nodeAccentHex, nodeIconColor } from "@/lib/canvas";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";
import type { SessionKind } from "@/types/terminal";

import { NodeFrame } from "./node-frame";
import { NodeGlyph } from "./node-glyph";
import { NodeTitle } from "./node-title";
import { TerminalIdleOverlay } from "./terminal/idle-overlay";
import { TerminalMenu } from "./terminal/menu";
import { useTerminalSession, type TerminalStatus } from "@/hooks/canvas/use-terminal-session";

type Props = NodeProps<FlowNode> & { kind: "terminal" | "agent" };

const STATUS_META: Record<TerminalStatus, { label: string; dot: string; text: string }> = {
  idle: { label: "Idle", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  starting: {
    label: "Starting",
    dot: "animate-pulse bg-amber-400",
    text: "text-amber-600 dark:text-amber-400",
  },
  running: {
    label: "Running",
    dot: "bg-emerald-400",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  stopped: { label: "Stopped", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  exited: { label: "Exited", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  failed: { label: "Failed", dot: "bg-destructive", text: "text-destructive" },
};

export function TerminalNode({ id, data, selected, kind, isConnectable }: Props) {
  const { updateNodeData, deleteElements } = useReactFlow();
  const { state } = useAgentsStore();
  const workspacePath = useWorkspacePath();
  const { workspace } = useWorkspaceOutlet();
  const [configOpen, setConfigOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isAgent = canvasNodeKind({ type: kind, data }) === "agent";
  const sessionKind: SessionKind = isAgent ? "agent" : "shell";
  const provider = data.provider ?? undefined;
  const preset = state.presets.find((candidate) => candidate.id === data.presetId);
  const inlineConfig = useMemo(
    () =>
      provider && (data.model || data.agent) ? { model: data.model, agent: data.agent } : undefined,
    [data.agent, data.model, provider],
  );
  const config =
    preset && provider && presetAppliesTo(preset, provider) ? preset.config : inlineConfig;

  const {
    containerRef,
    terminal,
    status,
    active,
    failure,
    launch,
    stop,
    reset,
    restart,
    scheduleFit,
    palette,
  } = useTerminalSession({
    id,
    data,
    isAgent,
    sessionKind,
    provider,
    config,
    prompts: state.prompts,
    workspacePath,
    workspaceId: workspace.id,
  });

  useEffect(() => {
    if (!data.autoStart) return;
    updateNodeData(
      id,
      (node) => {
        const next = { ...node.data };
        delete next.autoStart;
        return next;
      },
      { replace: true },
    );
  }, [data.autoStart, id, updateNodeData]);

  const summary = sessionSummary(data, state.providers, state.presets);
  const accentHex = nodeAccentHex(data);
  const iconColor = nodeIconColor(accentHex);
  const statusMeta = STATUS_META[status];
  const terminalForeground = palette.theme.foreground ?? "#ffffff";
  const terminalRed = palette.theme.red ?? "#f87171";

  const renderIcon = (className: string, style?: CSSProperties) => (
    <NodeGlyph
      provider={data.provider}
      kind={kind}
      icon={data.icon}
      className={className}
      style={style}
      agentFallback="dot"
    />
  );

  return (
    <NodeFrame
      selected={selected}
      accentHex={accentHex}
      minWidth={320}
      minHeight={220}
      connectable
      isConnectable={isConnectable}
      onResizeEnd={scheduleFit}
      header={
        <>
          {renderIcon("size-3.5 shrink-0", { color: iconColor })}
          <NodeTitle
            value={data.title}
            placeholder={kind === "agent" ? "Agent" : "Terminal"}
            onChange={(title) => updateNodeData(id, { title })}
          />
          <span
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-background/40 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]",
              statusMeta.text,
            )}
          >
            <span className={cn("size-1.5 rounded-full", statusMeta.dot)} />
            {statusMeta.label}
          </span>
          <TerminalMenu
            kind={kind}
            status={status}
            hasTerminal={Boolean(terminal)}
            onDetails={() => setDetailsOpen(true)}
            onEdit={() => setConfigOpen(true)}
            onLaunch={launch}
            onStop={stop}
            onReset={reset}
            onRestart={restart}
            onDelete={() => setDeleteOpen(true)}
          />
        </>
      }
    >
      <div className="relative flex-1" style={{ backgroundColor: palette.background }}>
        <div ref={containerRef} className="nodrag nowheel h-full w-full overflow-hidden p-1" />
        {!active && (
          <TerminalIdleOverlay
            background={palette.background}
            foreground={terminalForeground}
            red={terminalRed}
            icon={renderIcon("size-4", {
              color: `color-mix(in oklab, ${accentHex} 72%, ${terminalForeground})`,
            })}
            summary={summary}
            failure={failure}
            status={status}
            isAgent={isAgent}
            onLaunch={launch}
          />
        )}
      </div>
      {configOpen && (
        <EditTerminalDialog
          nodeId={id}
          kind={kind}
          data={data}
          onClose={() => setConfigOpen(false)}
        />
      )}
      <TerminalDetailsDialog
        terminal={{ type: kind, data }}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onDelete={() => {
          setDetailsOpen(false);
          setDeleteOpen(true);
        }}
      />
      <DeleteNodeDialog
        node={{ type: kind, data }}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={() => {
          void terminalService.killByNode(id).catch(() => {});
          void deleteElements({ nodes: [{ id }] });
        }}
      />
    </NodeFrame>
  );
}
