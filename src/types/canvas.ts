import { Node } from "@xyflow/react";

import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

export type CanvasNodeKind = "note" | "terminal" | "agent" | "browser";

export type CanvasArmKind = "terminal" | "note" | "browser";

export type TerminalTheme = "system" | "dark" | "light";

export interface CanvasNodeData extends Record<string, unknown> {
  title?: string;
  content?: string;
  text?: string;
  url?: string;
  color?: string;
  provider?: string | null;
  presetId?: string;
  model?: string;
  agent?: string;
  roleName?: string;
  roleText?: string;
  promptIds?: string[];
  autoStart?: boolean;
  icon?: WorkspaceIcon;
  accent?: WorkspaceColor;
  theme?: TerminalTheme;
  font?: string;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  selected?: boolean;
}

export interface CanvasSnapshot {
  nodes: Array<{
    id: string;
    type: CanvasNodeKind;
    position: { x: number; y: number };
    data: CanvasNodeData;
    width?: number;
    height?: number;
    selected?: boolean;
  }>;
  edges: CanvasEdge[];
}

export type FlowNode = Node<CanvasNodeData, CanvasNodeKind>;
