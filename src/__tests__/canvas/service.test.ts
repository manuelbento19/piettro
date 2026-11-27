import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasSnapshot } from "@/types/canvas";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import * as canvasService from "@/services/canvas";

beforeEach(() => {
  invokeMock.mockReset();
});

describe("canvas service", () => {
  it("maps the backend canvas onto a snapshot", async () => {
    invokeMock.mockResolvedValue({
      nodes: [
        {
          id: "n-1",
          kind: "note",
          title: "Plan",
          positionX: 10,
          positionY: 20,
          width: 200,
          height: 100,
          zIndex: 0,
          data: { title: "Plan", content: "draft" },
        },
      ],
      edges: [
        {
          id: "e-1",
          sourceId: "n-1",
          targetId: "n-2",
          sourceHandle: "out",
          targetHandle: "in",
        },
      ],
    });

    const snapshot = await canvasService.load("ws-1");

    expect(invokeMock).toHaveBeenCalledWith("canvas_load", { workspaceId: "ws-1" });
    expect(snapshot.nodes[0]).toMatchObject({
      id: "n-1",
      type: "note",
      position: { x: 10, y: 20 },
      width: 200,
      height: 100,
      data: { title: "Plan", content: "draft" },
    });
    expect(snapshot.edges[0]).toMatchObject({
      id: "e-1",
      source: "n-1",
      target: "n-2",
      sourceHandle: "out",
      targetHandle: "in",
    });
  });

  it("sends a camelCase payload, using array order as z-index", async () => {
    invokeMock.mockResolvedValue(undefined);
    const snapshot: CanvasSnapshot = {
      nodes: [
        { id: "n-1", type: "note", position: { x: 1, y: 2 }, data: { title: "A" } },
        {
          id: "n-2",
          type: "terminal",
          position: { x: 3, y: 4 },
          data: { title: "B" },
          width: 100,
          height: 50,
        },
      ],
      edges: [{ id: "e-1", source: "n-1", target: "n-2", sourceHandle: null, targetHandle: null }],
    };

    await canvasService.save("ws-1", snapshot);

    expect(invokeMock).toHaveBeenCalledWith("canvas_save", {
      workspaceId: "ws-1",
      nodes: [
        {
          id: "n-1",
          kind: "note",
          title: "A",
          positionX: 1,
          positionY: 2,
          width: null,
          height: null,
          zIndex: 0,
          data: { title: "A" },
        },
        {
          id: "n-2",
          kind: "terminal",
          title: "B",
          positionX: 3,
          positionY: 4,
          width: 100,
          height: 50,
          zIndex: 1,
          data: { title: "B" },
        },
      ],
      edges: [
        { id: "e-1", sourceId: "n-1", targetId: "n-2", sourceHandle: null, targetHandle: null },
      ],
    });
  });
});
