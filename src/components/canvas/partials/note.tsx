import { NOTE_COLOR_CLASSES, NOTE_COLORS } from "@/constants/canvas";
import { FlowNode } from "@/types/canvas";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { cn } from "cn";
import { ArrowUpRight, Check, StickyNote } from "lucide-react";
import { Link } from "react-router-dom";

import { LazyMarkdownEditor } from "@/components/lazy-markdown-editor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { noteColorHex, noteContent } from "@/lib/notes";

import { NodeTitle } from "./node-title";

export function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const content = noteContent(data);
  const color = (data.color as string) ?? "slate";
  const hex = noteColorHex(data.color);
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;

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
          "group/note relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)] transition-colors",
          selected
            ? "border-primary/40 ring-2 ring-primary/60"
            : "border-border/80 hover:border-border",
        )}
        style={{ backgroundColor: `color-mix(in oklab, ${hex} 6%, var(--card))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: hex }} />
        <div
          className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border/70 px-2.5"
          style={{ backgroundColor: `color-mix(in oklab, ${hex} 18%, var(--card))` }}
        >
          <StickyNote
            className="size-3.5"
            style={{ color: `color-mix(in oklab, ${hex} 75%, var(--foreground))` }}
          />
          <NodeTitle
            value={data.title}
            placeholder="Note"
            onChange={(title) => updateNodeData(id, { title })}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title="Note color"
                aria-label="Note color"
                className="nodrag flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span
                  className="size-3 rounded-full border border-black/10 dark:border-white/10"
                  style={{ backgroundColor: hex }}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="min-w-36">
              {NOTE_COLORS.map((key) => (
                <DropdownMenuItem
                  key={key}
                  onSelect={() => updateNodeData(id, { color: key })}
                  className="capitalize"
                >
                  <span
                    className={cn(
                      "size-3 rounded-full border border-black/10 dark:border-white/10",
                      NOTE_COLOR_CLASSES[key],
                    )}
                  />
                  {key}
                  {color === key && <Check className="ml-auto size-3.5" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <LazyMarkdownEditor
          value={content}
          autoFocus={content.length === 0}
          placeholder="Write something…"
          className="nodrag nowheel"
          onChange={(value) => updateNodeData(id, { content: value })}
        />
        <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-border/70 px-2.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {words} {words === 1 ? "word" : "words"}
          </span>
          <Link
            to={`/notes/${id}`}
            className="nodrag flex items-center gap-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Open
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    </>
  );
}
