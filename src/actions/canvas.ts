import type { CanvasSetState } from "@/stores/canvas";
import type { CanvasNodeData, CanvasNodeKind, CanvasSnapshot } from "@/types/canvas";

export function saveCanvasSnapshot(
  setState: CanvasSetState,
  workspaceId: string,
  snapshot: CanvasSnapshot,
): void {
  setState((prev) => ({
    ...(prev ?? { snapshots: {} }),
    snapshots: {
      ...(prev?.snapshots ?? {}),
      [workspaceId]: snapshot,
    },
  }));
}

export function clearCanvasSnapshot(setState: CanvasSetState, workspaceId: string): void {
  setState((prev) => {
    if (!prev?.snapshots?.[workspaceId]) return prev ?? { snapshots: {} };
    const { [workspaceId]: _, ...rest } = prev.snapshots;
    return { ...prev, snapshots: rest };
  });
}

export function addNode(
  setState: CanvasSetState,
  workspaceId: string,
  node: {
    id: string;
    type: CanvasNodeKind;
    position: { x: number; y: number };
    data: CanvasNodeData;
    width?: number;
    height?: number;
  },
): void {
  setState((prev) => {
    const base = prev ?? { snapshots: {} };
    const current = base.snapshots[workspaceId] ?? { nodes: [], edges: [] };
    return {
      ...base,
      snapshots: {
        ...base.snapshots,
        [workspaceId]: {
          ...current,
          nodes: [...current.nodes, node],
        },
      },
    };
  });
}
