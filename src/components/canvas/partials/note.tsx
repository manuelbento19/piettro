import { NOTE_COLOR_CLASSES, NOTE_COLORS } from "@/constants/canvas";
import { FlowNode } from "@/types/canvas";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { cn } from "cn";
import { StickyNote } from "lucide-react";
import { useState } from "react";

import { NodeTitle } from "./node-title";

export function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const content = data.content ?? data.text ?? "";
  const color = (data.color as string) ?? "slate";
  const [editing, setEditing] = useState(content.length === 0);

  return (
    <>
      <NodeResizer isVisible={selected} minWidth={180} minHeight={140} color="var(--primary)" />
      <div
        className={cn(
          "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
          selected ? "ring-2 ring-primary" : "border-border",
        )}
      >
        <div className="flex h-9 items-center gap-2 border-b border-border px-2.5">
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
        {editing ? (
          <textarea
            className="nodrag nowheel min-h-0 flex-1 resize-none bg-transparent p-3 text-sm outline-none"
            placeholder="Write a note..."
            value={content}
            autoFocus
            onChange={(event) =>
              updateNodeData(id, { content: event.target.value, text: event.target.value })
            }
          />
        ) : (
          <div
            className="nodrag nowheel min-h-0 flex-1 overflow-auto p-3 text-sm whitespace-pre-wrap"
            onDoubleClick={() => setEditing(true)}
          >
            {content || <span className="text-muted-foreground">Empty note.</span>}
          </div>
        )}
      </div>
    </>
  );
}
