import { NOTE_COLOR_CLASSES, NOTE_COLORS } from "@/constants/canvas";
import { FlowNode } from "@/types/canvas";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { cn } from "cn";
import { StickyNote } from "lucide-react";

import { MarkdownEditor } from "@/components/markdown-editor";
import { noteContent } from "@/lib/notes";

import { NodeTitle } from "./node-title";

export function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const content = noteContent(data);
  const color = (data.color as string) ?? "slate";

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={180}
        minHeight={140}
        color="var(--primary)"
        handleClassName="nodrag nopan resize-handle"
        lineClassName="nodrag nopan resize-line"
      />
      <div
        className={cn(
          "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]",
          selected ? "border-primary/40 ring-2 ring-primary/60" : "border-border/80",
        )}
      >
        <div className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border/70 bg-muted/20 px-2.5">
          <StickyNote className="size-3.5 text-muted-foreground" />
          <NodeTitle
            value={data.title}
            placeholder="Note"
            onChange={(title) => updateNodeData(id, { title })}
          />
          <div className="flex items-center gap-1">
            {NOTE_COLORS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => updateNodeData(id, { color: key })}
                className={cn(
                  "nodrag size-2.5 rounded-full",
                  NOTE_COLOR_CLASSES[key],
                  color === key && "ring-1 ring-foreground",
                )}
              />
            ))}
          </div>
        </div>
        <MarkdownEditor
          value={content}
          autoFocus={content.length === 0}
          className="nodrag nowheel"
          onChange={(value) => updateNodeData(id, { content: value })}
        />
      </div>
    </>
  );
}
