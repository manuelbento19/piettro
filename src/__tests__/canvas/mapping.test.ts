import { DEFAULT_SIZES } from "@/constants/canvas";
import {
  getSpawnCenter,
  nextGridPosition,
  setSpawnCenterResolver,
  toCanvasEdge,
  toCanvasNode,
  toFlowEdge,
  toFlowNode,
} from "@/lib/canvas";
import type { FlowNode } from "@/types/canvas";
import { describe, expect, it } from "vitest";

describe("canvas mapping", () => {
  it("has sizes for all node kinds", () => {
    expect(DEFAULT_SIZES.note.width).toBeGreaterThan(0);
    expect(DEFAULT_SIZES.terminal.height).toBeGreaterThan(0);
    expect(DEFAULT_SIZES.agent.height).toBeGreaterThan(0);
  });

  it("places new nodes on a free grid cell", () => {
    const center = { x: 0, y: 0 };
    const first = nextGridPosition([], center);
    const second = nextGridPosition([{ position: first }], center);
    expect(first).not.toEqual(second);
  });

  it("reads the registered spawn center", () => {
    expect(getSpawnCenter()).toBeNull();
    setSpawnCenterResolver(() => ({ x: 1000, y: 2000 }));
    expect(getSpawnCenter()).toEqual({ x: 1000, y: 2000 });
    setSpawnCenterResolver(null);
    expect(getSpawnCenter()).toBeNull();
  });

  it("restores stored sizes and falls back to defaults", () => {
    const stored = toFlowNode({
      id: "n-1",
      type: "terminal",
      position: { x: 1, y: 2 },
      data: {},
      width: 420,
      height: 260,
    });
    expect(stored).toMatchObject({
      width: 420,
      height: 260,
      measured: { width: 420, height: 260 },
      dragHandle: ".node-drag-handle",
    });

    const fallback = toFlowNode({
      id: "n-2",
      type: "note",
      position: { x: 0, y: 0 },
      data: {},
    });
    expect(fallback.width).toBe(DEFAULT_SIZES.note.width);
    expect(fallback.height).toBe(DEFAULT_SIZES.note.height);
    expect(fallback.measured).toEqual({
      width: DEFAULT_SIZES.note.width,
      height: DEFAULT_SIZES.note.height,
    });
  });

  it("keeps transient selection flags while mapping", () => {
    const flow = toFlowNode({
      id: "n-1",
      type: "note",
      position: { x: 0, y: 0 },
      data: {},
      selected: true,
    });
    expect(flow.selected).toBe(true);
    expect(toCanvasNode(flow).selected).toBe(true);
  });

  it("maps edges both ways without losing handles", () => {
    const flow = toFlowEdge({
      id: "e-1",
      source: "n-1",
      target: "n-2",
      sourceHandle: "out",
      targetHandle: null,
    });
    expect(flow).toMatchObject({ source: "n-1", target: "n-2", sourceHandle: "out" });
    expect(toCanvasEdge(flow)).toEqual({
      id: "e-1",
      source: "n-1",
      target: "n-2",
      sourceHandle: "out",
      targetHandle: null,
    });
  });

  it("persists explicit sizes and measured fallbacks", () => {
    const explicit: FlowNode = {
      id: "n-1",
      type: "terminal",
      position: { x: 1, y: 2 },
      data: {},
      width: 500,
      height: 300,
      measured: { width: 100, height: 100 },
    };
    expect(toCanvasNode(explicit)).toMatchObject({ width: 500, height: 300 });

    const measured: FlowNode = {
      id: "n-2",
      type: "note",
      position: { x: 3, y: 4 },
      data: {},
      measured: { width: 240, height: 160 },
    };
    expect(toCanvasNode(measured)).toMatchObject({ width: 240, height: 160 });
  });
});
