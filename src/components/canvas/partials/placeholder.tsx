import { useState } from "react";
import { Bot, Settings2 } from "lucide-react";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";
import { DEFAULT_WORKSPACE_COLOR, DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";

import { NodeTitle } from "./node-title";
import { WorkspaceGlyph } from "./workspace-glyph";

export function PlaceholderNode({
  id,
  data,
  selected,
  kind,
}: NodeProps<FlowNode> & { kind: "terminal" | "agent" }) {
  const { updateNodeData } = useReactFlow();
  const { state } = useAgentsStore();
  const [configOpen, setConfigOpen] = useState(false);

  const summary =
    kind === "agent" && !data.provider
      ? "Not configured"
      : sessionSummary(data, state.providers, state.presets);
  const accentHex = WORKSPACE_COLOR_HEX[data.accent ?? DEFAULT_WORKSPACE_COLOR];
  const iconColor = `color-mix(in oklab, ${accentHex} 75%, var(--foreground))`;

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={320}
        minHeight={220}
        color="var(--primary)"
        handleClassName="nodrag nopan resize-handle"
        lineClassName="nodrag nopan resize-line"
      />
      <div
        className={cn(
          "relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]",
          selected ? "border-primary/40 ring-2 ring-primary/60" : "border-border/80",
        )}
        style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 6%, var(--card))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: accentHex }} />
        <div
          className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border/70 px-2.5"
          style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 18%, var(--card))` }}
        >
          {data.provider ? (
            <AgentIcon provider={data.provider} className="size-3.5" style={{ color: iconColor }} />
          ) : kind === "agent" ? (
            <Bot className="size-3.5" style={{ color: iconColor }} />
          ) : (
            <WorkspaceGlyph
              icon={data.icon ?? DEFAULT_WORKSPACE_ICON}
              className="size-3.5"
              style={{ color: iconColor }}
            />
          )}
          <NodeTitle
            value={data.title}
            placeholder={kind === "agent" ? "Agent" : "Terminal"}
            onChange={(title) => updateNodeData(id, { title })}
          />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-3 text-center">
          <p className="text-xs text-muted-foreground">{summary}</p>
          <Button
            size="sm"
            variant="secondary"
            className="nodrag"
            onClick={() => setConfigOpen(true)}
          >
            <Settings2 />
            Configure
          </Button>
        </div>
        {configOpen && (
          <EditTerminalDialog
            nodeId={id}
            kind={kind}
            data={data}
            onClose={() => setConfigOpen(false)}
          />
        )}
      </div>
    </>
  );
}
