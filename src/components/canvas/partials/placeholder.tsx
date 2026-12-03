import { useState } from "react";
import { Bot, Settings2 } from "lucide-react";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { WORKSPACE_ICON_COMPONENTS, WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";
import type { WorkspaceIcon } from "@/types/workspace";
import { DEFAULT_WORKSPACE_COLOR, DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";

import { NodeTitle } from "./node-title";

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
          "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
          selected ? "ring-2 ring-primary" : "border-border",
        )}
      >
        <div className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border px-2.5">
          {(() => {
            const iconColor = WORKSPACE_COLOR_HEX[data.accent ?? DEFAULT_WORKSPACE_COLOR];
            if (data.provider) {
              return (
                <AgentIcon
                  provider={data.provider}
                  className="size-3.5"
                  style={{ color: iconColor }}
                />
              );
            }
            if (kind === "agent") {
              return <Bot className="size-3.5" style={{ color: iconColor }} />;
            }
            const icon = data.icon ?? DEFAULT_WORKSPACE_ICON;
            return <WorkspaceGlyph icon={icon} className="size-3.5" style={{ color: iconColor }} />;
          })()}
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

function WorkspaceGlyph({
  icon,
  className,
  style,
}: {
  icon: WorkspaceIcon;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = WORKSPACE_ICON_COMPONENTS[icon];
  return <Icon className={className} style={style} />;
}
