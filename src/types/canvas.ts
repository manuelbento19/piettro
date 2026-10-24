import { Node } from "@xyflow/react";

export type CanvasNodeKind = "note" | "terminal" | "agent";

export interface CanvasNodeData extends Record<string, unknown> {
  title?: string;
  content?: string;
  text?: string;
  color?: string;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
}

export interface CanvasSnapshot {
  nodes: Array<{
    id: string;
    type: CanvasNodeKind;
    position: { x: number; y: number };
    data: CanvasNodeData;
    width?: number;
    height?: number;
  }>;
  edges: CanvasEdge[];
  viewport?: { x: number; y: number; zoom: number };
}

export type FlowNode = Node<CanvasNodeData, CanvasNodeKind>;
