import type { CSSProperties } from "react";
import { Bot } from "lucide-react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import type { CanvasNodeKind } from "@/types/canvas";
import type { WorkspaceIcon } from "@/types/workspace";

type Props = {
  provider?: string | null;
  kind: Extract<CanvasNodeKind, "terminal" | "agent">;
  icon?: WorkspaceIcon;
  className?: string;
  style?: CSSProperties;
  agentFallback?: "bot" | "dot";
};

export function NodeGlyph({
  provider,
  kind,
  icon,
  className,
  style,
  agentFallback = "bot",
}: Props) {
  if (provider) {
    return <AgentIcon provider={provider} className={className} style={style} />;
  }
  if (kind === "agent") {
    return agentFallback === "dot" ? (
      <span className={cn(className, "rounded-sm bg-muted-foreground/40")} style={style} />
    ) : (
      <Bot className={className} style={style} />
    );
  }
  return (
    <WorkspaceGlyph icon={icon ?? DEFAULT_WORKSPACE_ICON} className={className} style={style} />
  );
}
