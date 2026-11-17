import { EMPTY_CANVAS, getSnapshot, updateSnapshotInState, withSnapshot } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";
import { describe, expect, it } from "vitest";

const snapshot: CanvasSnapshot = {
  nodes: [
    {
      id: "n-1",
      type: "note",
      position: { x: 10, y: 20 },
      data: { title: "One" },
    },
  ],
  edges: [],
};

describe("canvas store", () => {
  it("returns an empty snapshot for an unknown workspace", () => {
    expect(getSnapshot(undefined, "ws-1")).toBe(EMPTY_CANVAS);
  });

  it("stores snapshots per workspace without mutating the previous state", () => {
    const state = withSnapshot(undefined, "ws-1", snapshot);
    expect(getSnapshot(state, "ws-1")).toEqual(snapshot);
    expect(getSnapshot(state, "ws-2")).toBe(EMPTY_CANVAS);

    const next = withSnapshot(state, "ws-2", EMPTY_CANVAS);
    expect(next).not.toBe(state);
    expect(next.snapshots).not.toBe(state.snapshots);
    expect(getSnapshot(next, "ws-1")).toEqual(snapshot);
  });

  it("reloads a snapshot without duplicating nodes", () => {
    const state = withSnapshot(undefined, "ws-1", snapshot);
    const reloaded = withSnapshot(state, "ws-1", snapshot);

    expect(getSnapshot(reloaded, "ws-1").nodes).toHaveLength(1);
  });

  it("applies updates to the current snapshot", () => {
    const state = withSnapshot(undefined, "ws-1", snapshot);
    const next = updateSnapshotInState(state, "ws-1", (current) => ({
      ...current,
      nodes: current.nodes.map((node) => ({ ...node, selected: true })),
    }));

    expect(getSnapshot(next, "ws-1").nodes[0]?.selected).toBe(true);
    expect(getSnapshot(state, "ws-1").nodes[0]?.selected).toBeUndefined();
  });
});
