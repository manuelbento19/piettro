import { describe, expect, it } from "vitest";
import type { Edge, Node } from "@xyflow/react";
import { CanvasRole } from "@/lib/canvas";

describe("canConnect", () => {
  it("allows connecting two terminals", () => {
    const nodes = [
      { id: "a", type: "terminal" },
      { id: "b", type: "terminal" },
    ] as Node[];
    expect(CanvasRole.canConnect({ source: "a", target: "b" }, nodes, [])).toBe(true);
  });

  it("blocks note connections", () => {
    const nodes = [
      { id: "a", type: "note" },
      { id: "b", type: "terminal" },
    ] as Node[];
    expect(CanvasRole.canConnect({ source: "a", target: "b" }, nodes, [])).toBe(false);
  });

  it("blocks browser connections", () => {
    const nodes = [
      { id: "a", type: "browser" },
      { id: "b", type: "terminal" },
    ] as Node[];
    expect(CanvasRole.canConnect({ source: "a", target: "b" }, nodes, [])).toBe(false);
  });

  it("blocks self-loops", () => {
    const nodes = [{ id: "a", type: "agent" }] as Node[];
    expect(CanvasRole.canConnect({ source: "a", target: "a" }, nodes, [])).toBe(false);
  });

  it("blocks duplicate edges", () => {
    const nodes = [
      { id: "a", type: "terminal" },
      { id: "b", type: "agent" },
    ] as Node[];
    const edges = [{ source: "a", target: "b" }] as Edge[];
    expect(CanvasRole.canConnect({ source: "a", target: "b" }, nodes, edges)).toBe(false);
  });
});
