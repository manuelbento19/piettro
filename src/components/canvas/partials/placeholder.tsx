import { useState } from "react";
import { Bot, Settings2, SquareTerminal } from "lucide-react";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { WORKSPACE_ICON_COMPONENTS } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";
import type { WorkspaceIcon } from "@/types/workspace";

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
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
        selected ? "ring-2 ring-primary" : "border-border",
      )}
    >
      <div className="flex h-9 items-center gap-2 border-b border-border px-2.5">
        {data.provider ? (
          <AgentIcon provider={data.provider} className="size-3.5 text-muted-foreground" />
        ) : kind === "agent" ? (
          <Bot className="size-3.5 text-muted-foreground" />
        ) : data.icon ? (
          <WorkspaceGlyph icon={data.icon} className="size-3.5 text-muted-foreground" />
        ) : (
          <SquareTerminal className="size-3.5 text-muted-foreground" />
        )}
        <input
          className="nodrag min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
          placeholder={kind === "agent" ? "Agent" : "Terminal"}
          value={data.title ?? ""}
          onChange={(event) => updateNodeData(id, { title: event.target.value })}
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
  );
}

function WorkspaceGlyph({ icon, className }: { icon: WorkspaceIcon; className?: string }) {
  const Icon = WORKSPACE_ICON_COMPONENTS[icon];
  return <Icon className={className} />;
}
