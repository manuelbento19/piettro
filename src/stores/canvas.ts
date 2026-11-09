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

export function getSnapshot(state: CanvasState, workspaceId: string): CanvasSnapshot {
  return state.snapshots[workspaceId] ?? { nodes: [], edges: [] };
}
