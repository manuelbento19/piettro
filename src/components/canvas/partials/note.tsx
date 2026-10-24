import { NOTE_COLORS } from "@/constants/canvas";
import { FlowNode } from "@/types/canvas";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { cn } from "cn";
import { StickyNote } from "lucide-react";
import { useState } from "react";

export function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const content = data.content ?? data.text ?? "";
  const color = (data.color as string) ?? "slate";
  const [editing, setEditing] = useState(content.length === 0);

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
        selected ? "ring-2 ring-primary" : "border-border",
      )}
    >
      <div className="flex h-9 items-center gap-2 border-b border-border px-2.5">
        <StickyNote className="size-3.5 text-muted-foreground" />
        <input
          className="nodrag min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
          placeholder="Note"
          value={data.title ?? ""}
          onChange={(event) => updateNodeData(id, { title: event.target.value })}
        />
        <div className="flex items-center gap-1">
          {NOTE_COLORS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => updateNodeData(id, { color: key })}
              className={cn(
                "nodrag size-2.5 rounded-full",
                key === "slate"
                  ? "bg-muted-foreground"
                  : key === "amber"
                    ? "bg-amber-400"
                    : key === "emerald"
                      ? "bg-emerald-400"
                      : key === "sky"
                        ? "bg-sky-400"
                        : "bg-rose-400",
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
  );
}
