import { DEFAULT_SIZES } from "@/constants/canvas";
import { DEFAULT_WORKSPACE_COLOR, WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import {
  CanvasEdge,
  CanvasNodeData,
  CanvasNodeKind,
  FlowNode,
  type CanvasSnapshot,
} from "@/types/canvas";
import { Edge, Node } from "@xyflow/react";

export function toFlowEdge(edge: CanvasEdge): Edge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? undefined,
    targetHandle: edge.targetHandle ?? undefined,
    selected: edge.selected,
  };
}

export function toCanvasEdge(edge: Edge): CanvasEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
    selected: edge.selected,
  };
}

export function toFlowNode(node: CanvasSnapshot["nodes"][number]): FlowNode {
  const width = node.width ?? DEFAULT_SIZES[node.type].width;
  const height = node.height ?? DEFAULT_SIZES[node.type].height;

  return {
    id: node.id,
    type: node.type,
    position: node.position,
    data: node.data,
    dragHandle: ".node-drag-handle",
    width,
    height,
    measured: { width, height },
    selected: node.selected,
  };
}

export function toCanvasNode(node: Node): CanvasSnapshot["nodes"][number] {
  const data = { ...(node.data as CanvasNodeData) };
  delete data.autoStart;

  return {
    id: node.id,
    type: node.type as CanvasNodeKind,
    position: node.position,
    data,
    width: node.width ?? node.measured?.width,
    height: node.height ?? node.measured?.height,
    selected: node.selected,
  };
}

export function removeCanvasNode(
  snapshot: CanvasSnapshot,
  nodeIds: string | string[],
): CanvasSnapshot {
  const ids = new Set(typeof nodeIds === "string" ? [nodeIds] : nodeIds);
  return {
    ...snapshot,
    nodes: snapshot.nodes.filter((node) => !ids.has(node.id)),
    edges: snapshot.edges.filter((edge) => !ids.has(edge.source) && !ids.has(edge.target)),
  };
}

export function canvasNodeKind(node: {
  type: CanvasNodeKind;
  data: CanvasNodeData;
}): CanvasNodeKind {
  if (node.type === "note") return "note";
  if (node.type === "browser") return "browser";
  return node.type === "agent" || node.data.provider ? "agent" : "terminal";
}

export function nodeAccentHex(data: CanvasNodeData): string {
  return WORKSPACE_COLOR_HEX[data.accent ?? DEFAULT_WORKSPACE_COLOR];
}

export function nodeIconColor(accentHex: string): string {
  return `color-mix(in oklab, ${accentHex} 75%, var(--foreground))`;
}

type Position = { x: number; y: number };

export const DEFAULT_SPAWN_CENTER: Position = { x: 320, y: 200 };

let spawnCenterResolver: (() => Position | null) | null = null;

export function setSpawnCenterResolver(resolver: (() => Position | null) | null): void {
  spawnCenterResolver = resolver;
}

export function getSpawnCenter(): Position | null {
  return spawnCenterResolver?.() ?? null;
}

export function nextGridPosition(
  existing: Array<{ position: { x: number; y: number } }>,
  center: { x: number; y: number },
): { x: number; y: number } {
  const columns = 4;
  const gap = 48;
  const stepX = DEFAULT_SIZES.note.width + gap;
  const stepY = DEFAULT_SIZES.note.height + gap;

  const occupied = new Set(
    existing.map((node) => `${Math.round(node.position.x)},${Math.round(node.position.y)}`),
  );
  for (let index = 0; index < 256; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = center.x + (column - (columns - 1) / 2) * stepX;
    const y = center.y + (row - 0.5) * stepY;
    if (!occupied.has(`${Math.round(x)},${Math.round(y)}`)) {
      return { x, y };
    }
  }
  return { x: center.x, y: center.y };
}

export abstract class CanvasRole {
  private static CONNECTABLE_KINDS: CanvasNodeKind[] = ["agent", "terminal"];

  static kindOf(node: Node | undefined): CanvasNodeKind | null {
    if (!node) return null;
    return (node.type ?? null) as CanvasNodeKind | null;
  }

  static canConnect(
    connection: { source?: string | null; target?: string | null },
    nodes: Node[],
    edges: Edge[],
  ): boolean {
    const { source, target } = connection;
    if (!source || !target) return false;
    if (source === target) return false;

    const sourceKind = this.kindOf(nodes.find((node) => node.id === source));
    const targetKind = this.kindOf(nodes.find((node) => node.id === target));
    if (!sourceKind || !targetKind) return false;
    if (
      !this.CONNECTABLE_KINDS.includes(sourceKind) ||
      !this.CONNECTABLE_KINDS.includes(targetKind)
    ) {
      return false;
    }

    return !edges.some((edge) => edge.source === source && edge.target === target);
  }
}
