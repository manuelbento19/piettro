import { FlowNode } from "@/types/canvas";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { cn } from "cn";
import { Bot, SquareTerminal } from "lucide-react";

export function PlaceholderNode({
  id,
  data,
  selected,
  kind,
}: NodeProps<FlowNode> & { kind: "terminal" | "agent" }) {
  const { updateNodeData } = useReactFlow();
  const Icon = kind === "agent" ? Bot : SquareTerminal;

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
        selected ? "ring-2 ring-primary" : "border-border",
      )}
    >
      <div className="flex h-9 items-center gap-2 border-b border-border px-2.5">
        <Icon className="size-3.5 text-muted-foreground" />
        <input
          className="nodrag min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
          placeholder={kind === "agent" ? "Agent" : "Terminal"}
          value={data.title ?? ""}
          onChange={(event) => updateNodeData(id, { title: event.target.value })}
        />
      </div>
      <div className="flex flex-1 items-center justify-center text-center text-xs text-muted-foreground">
        {kind === "agent" ? "Agent (connect backend later)" : "Terminal (connect backend later)"}
      </div>
    </div>
  );
}
