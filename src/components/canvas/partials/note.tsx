import { FlowNode } from "@/types/canvas";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { ArrowUpRight, StickyNote } from "lucide-react";
import { Link } from "react-router-dom";

import { LazyMarkdownEditor } from "@/components/lazy-markdown-editor";
import { NoteColorMenu } from "@/components/notes/color-picker";
import { nodeIconColor } from "@/lib/canvas";
import { formatWordCount, wordCount } from "@/lib/format";
import { noteColorHex, noteContent } from "@/lib/notes";

import { NodeFrame } from "./node-frame";
import { NodeTitle } from "./node-title";

export function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const content = noteContent(data);
  const hex = noteColorHex(data.color);
  const words = wordCount(content);

  return (
    <NodeFrame
      selected={selected}
      accentHex={hex}
      minWidth={180}
      minHeight={140}
      className="group/note transition-colors hover:border-border"
      header={
        <>
          <StickyNote className="size-3.5" style={{ color: nodeIconColor(hex) }} />
          <NodeTitle
            value={data.title}
            placeholder="Note"
            onChange={(title) => updateNodeData(id, { title })}
          />
          <NoteColorMenu value={data.color} onChange={(color) => updateNodeData(id, { color })} />
        </>
      }
    >
      <LazyMarkdownEditor
        value={content}
        autoFocus={content.length === 0}
        placeholder="Write something…"
        className="nodrag nowheel"
        onChange={(value) => updateNodeData(id, { content: value })}
      />
      <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-border/70 px-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          {formatWordCount(words)}
        </span>
        <Link
          to={`/notes/${id}`}
          className="nodrag flex items-center gap-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Open
          <ArrowUpRight className="size-3" />
        </Link>
      </div>
    </NodeFrame>
  );
}
