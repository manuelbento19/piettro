import { lazy, Suspense } from "react";
import { LoaderCircle } from "lucide-react";
import type { NodeProps } from "@xyflow/react";

import type { FlowNode } from "@/types/canvas";

import { PlaceholderNode } from "./placeholder";

const RealTerminalNode = lazy(() =>
  import("./terminal").then((module) => ({ default: module.TerminalNode })),
);

function TerminalNodeFallback({ kind }: { kind: "terminal" | "agent" }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl border border-border/80 bg-card text-muted-foreground shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]">
      <LoaderCircle className="size-5 animate-spin" />
      <span className="text-xs font-medium capitalize">Loading {kind}...</span>
    </div>
  );
}

export function TerminalNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider !== undefined || data?.title) {
    return (
      <Suspense fallback={<TerminalNodeFallback kind="terminal" />}>
        <RealTerminalNode {...props} kind="terminal" />
      </Suspense>
    );
  }
  return <PlaceholderNode {...props} kind="terminal" />;
}

export function AgentNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider) {
    return (
      <Suspense fallback={<TerminalNodeFallback kind="agent" />}>
        <RealTerminalNode {...props} kind="agent" />
      </Suspense>
    );
  }
  return <PlaceholderNode {...props} kind="agent" />;
}
