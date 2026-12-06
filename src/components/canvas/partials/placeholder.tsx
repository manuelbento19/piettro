import { useState } from "react";
import { Settings2 } from "lucide-react";
import { NodeProps, useReactFlow } from "@xyflow/react";

import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { sessionSummary } from "@/lib/agents";
import { nodeAccentHex, nodeIconColor } from "@/lib/canvas";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";

import { NodeFrame } from "./node-frame";
import { NodeGlyph } from "./node-glyph";
import { NodeTitle } from "./node-title";

export function PlaceholderNode({
  id,
  data,
  selected,
  kind,
  isConnectable,
}: NodeProps<FlowNode> & { kind: "terminal" | "agent" }) {
  const { updateNodeData } = useReactFlow();
  const { state } = useAgentsStore();
  const [configOpen, setConfigOpen] = useState(false);

  const summary =
    kind === "agent" && !data.provider
      ? "Not configured"
      : sessionSummary(data, state.providers, state.presets);
  const accentHex = nodeAccentHex(data);
  const iconColor = nodeIconColor(accentHex);

  return (
    <NodeFrame
      selected={selected}
      accentHex={accentHex}
      minWidth={320}
      minHeight={220}
      connectable
      isConnectable={isConnectable}
      header={
        <>
          <NodeGlyph
            provider={data.provider}
            kind={kind}
            icon={data.icon}
            className="size-3.5"
            style={{ color: iconColor }}
          />
          <NodeTitle
            value={data.title}
            placeholder={kind === "agent" ? "Agent" : "Terminal"}
            onChange={(title) => updateNodeData(id, { title })}
          />
        </>
      }
    >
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
    </NodeFrame>
  );
}
