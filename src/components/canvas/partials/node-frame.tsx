import type { ReactNode } from "react";
import { Handle, NodeResizer, Position } from "@xyflow/react";
import { cn } from "cn";

type Props = {
  selected: boolean;
  accentHex: string;
  minWidth: number;
  minHeight: number;
  header: ReactNode;
  children: ReactNode;
  onResizeEnd?: () => void;
  className?: string;
  connectable?: boolean;
  isConnectable?: boolean;
};

export function NodeFrame({
  selected,
  accentHex,
  minWidth,
  minHeight,
  header,
  children,
  onResizeEnd,
  className,
  connectable = false,
  isConnectable = true,
}: Props) {
  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={minWidth}
        minHeight={minHeight}
        color="var(--primary)"
        handleClassName="nodrag nopan resize-handle"
        lineClassName="nodrag nopan resize-line"
        onResizeEnd={onResizeEnd}
      />
      <div
        className={cn(
          "canvas-node-card relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]",
          selected ? "border-primary/40 ring-2 ring-primary/60" : "border-border/80",
          className,
        )}
        style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 6%, var(--card))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: accentHex }} />
        <div
          className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border/70 px-2.5"
          style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 18%, var(--card))` }}
        >
          {header}
        </div>
        {children}
      </div>
      {connectable && (
        <>
          <Handle id="out" type="source" position={Position.Right} isConnectable={isConnectable} />
          <Handle id="in" type="target" position={Position.Left} isConnectable={isConnectable} />
        </>
      )}
    </>
  );
}
