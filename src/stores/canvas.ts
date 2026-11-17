import { create } from "@bentoo/state-man";

import type { CanvasSnapshot } from "@/types/canvas";

export interface CanvasState {
  snapshots: Record<string, CanvasSnapshot>;
}

const initial: CanvasState = {
  snapshots: {},
};

export const useCanvasStore = create(initial);

export type CanvasSetState = (data: CanvasState | ((prev?: CanvasState) => CanvasState)) => void;

export const EMPTY_CANVAS: CanvasSnapshot = { nodes: [], edges: [] };

export function getSnapshot(state: CanvasState | undefined, workspaceId: string): CanvasSnapshot {
  return state?.snapshots[workspaceId] ?? EMPTY_CANVAS;
}

export function withSnapshot(
  state: CanvasState | undefined,
  workspaceId: string,
  snapshot: CanvasSnapshot,
): CanvasState {
  const current = state ?? initial;
  return {
    ...current,
    snapshots: { ...current.snapshots, [workspaceId]: snapshot },
  };
}

export function updateSnapshotInState(
  state: CanvasState | undefined,
  workspaceId: string,
  update: (snapshot: CanvasSnapshot) => CanvasSnapshot,
): CanvasState {
  return withSnapshot(state, workspaceId, update(getSnapshot(state, workspaceId)));
}
