import { Panel } from "@xyflow/react";

export function CanvasStats({ nodes, edges }: { nodes: number; edges: number }) {
  return (
    <Panel position="bottom-right">
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-popover/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground backdrop-blur">
        <span>{nodes} nodes</span>
        <span className="text-border">·</span>
        <span>{edges} links</span>
      </div>
    </Panel>
  );
}
