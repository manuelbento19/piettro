import { MiniMap } from "@xyflow/react";

import { nodeAccentHex } from "@/lib/canvas";
import type { FlowNode } from "@/types/canvas";

export function CanvasMiniMap() {
  return (
    <MiniMap<FlowNode>
      position="bottom-right"
      pannable
      zoomable
      ariaLabel="Canvas minimap"
      nodeColor={(node) => nodeAccentHex(node.data)}
      nodeBorderRadius={4}
      nodeStrokeColor="var(--background)"
      nodeStrokeWidth={2}
      style={{ marginBottom: 56 }}
      className="canvas-minimap"
    />
  );
}
