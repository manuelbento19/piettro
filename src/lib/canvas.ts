import { DEFAULT_SIZES } from "@/constants/canvas";
import { CanvasNodeData, CanvasNodeKind, FlowNode, type CanvasSnapshot } from "@/types/canvas";
import { Edge, Node } from "@xyflow/react";

export function toFlowNode(node: CanvasSnapshot["nodes"][number]): FlowNode {
  return {
    id: node.id,
    type: node.type,
    position: node.position,
    data: node.data,
    width: node.width ?? DEFAULT_SIZES[node.type].width,
    height: node.height ?? DEFAULT_SIZES[node.type].height,
  };
}

export function toCanvasNode(node: Node): CanvasSnapshot["nodes"][number] {
  return {
    id: node.id,
    type: node.type as CanvasNodeKind,
    position: node.position,
    data: node.data as CanvasNodeData,
    width: node.width ?? node.measured?.width,
    height: node.height ?? node.measured?.height,
  };
}

export function nextGridPosition(
  existing: Array<{ position: { x: number; y: number } }>,
  center: { x: number; y: number },
  columns = 4,
): { x: number; y: number } {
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
