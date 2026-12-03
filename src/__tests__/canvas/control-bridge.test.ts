import { createElement } from "react";
import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { handlers, invokeMock } = vi.hoisted(() => ({
  handlers: new Map<string, (event: { payload: unknown }) => void>(),
  invokeMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((event: string, handler: (event: { payload: unknown }) => void) => {
    handlers.set(event, handler);
    return Promise.resolve(() => {
      handlers.delete(event);
    });
  }),
}));

vi.mock("@/lib/utils", () => ({ generateRandomId: () => "node-1" }));

import { ControlBridge } from "@/components/layouts/control-bridge";
import { nextGridPosition, setSpawnCenterResolver } from "@/lib/canvas";
import { applyControlNote, createControlEdge, createControlNode } from "@/lib/control";
import { useCanvasStore } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";

const empty: CanvasSnapshot = { nodes: [], edges: [] };
const withNodes: CanvasSnapshot = {
  nodes: [
    { id: "a", type: "agent", position: { x: 0, y: 0 }, data: { title: "Agent" } },
    { id: "b", type: "terminal", position: { x: 100, y: 0 }, data: { title: "Terminal" } },
  ],
  edges: [],
};

async function renderBridge(snapshot: CanvasSnapshot = empty) {
  const backend = {
    nodes: snapshot.nodes.map((node, index) => ({
      id: node.id,
      kind: node.type,
      title: null,
      positionX: node.position.x,
      positionY: node.position.y,
      width: node.width ?? null,
      height: node.height ?? null,
      zIndex: index,
      data: node.data,
    })),
    edges: snapshot.edges.map((edge) => ({
      id: edge.id,
      sourceId: edge.source,
      targetId: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    })),
  };
  invokeMock.mockImplementation((command: string) => {
    if (command === "canvas_load") return Promise.resolve(backend);
    return Promise.resolve();
  });
  render(createElement(ControlBridge, { workspaceId: "ws-1" }));
  await waitFor(() => expect(handlers.has("control:create-terminal")).toBe(true));
  await waitFor(() => expect(handlers.has("control:create-edge")).toBe(true));
  await waitFor(() => {
    const loaded = useCanvasStore.getState()?.snapshots["ws-1"];
    expect(loaded?.nodes.map((node) => node.id)).toEqual(snapshot.nodes.map((node) => node.id));
    expect(loaded?.edges.map((edge) => edge.id)).toEqual(snapshot.edges.map((edge) => edge.id));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  useCanvasStore.setState({ snapshots: {} });
  invokeMock.mockReset();
  handlers.clear();
  invokeMock.mockImplementation((command: string) => {
    if (command === "canvas_load") return Promise.resolve(empty);
    return Promise.resolve();
  });
});

describe("control canvas node", () => {
  it("creates an auto-starting agent from provider and name", () => {
    const node = createControlNode(
      {
        provider: " opencode ",
        name: " Reviewer ",
      },
      empty,
    );

    expect(node.type).toBe("agent");
    expect(node.data).toMatchObject({
      title: "Reviewer",
      provider: "opencode",
      autoStart: true,
    });
  });

  it("creates a shell terminal with a default title", () => {
    const node = createControlNode({}, empty);
    expect(node.type).toBe("terminal");
    expect(node.data.title).toBe("Terminal");
    expect(node.data.autoStart).toBeUndefined();
  });

  it("accepts a custom terminal title", () => {
    const node = createControlNode({ name: " Logs " }, empty);
    expect(node.data.title).toBe("Logs");
  });

  it("creates an edge between connectable nodes", () => {
    expect(
      createControlEdge({ source: " a ", target: " b ", sourceHandle: " out " }, withNodes),
    ).toEqual({
      id: "node-1",
      source: "a",
      target: "b",
      sourceHandle: "out",
    });
  });

  it("rejects self loops, notes and duplicate edges", () => {
    expect(createControlEdge({ source: "a", target: "a" }, withNodes)).toBeNull();
    expect(createControlEdge({ source: "a", target: "note" }, withNodes)).toBeNull();
    expect(
      createControlEdge(
        { source: "a", target: "b" },
        {
          ...withNodes,
          edges: [{ id: "edge-1", source: "a", target: "b" }],
        },
      ),
    ).toBeNull();
  });

  it("creates and edits notes from control params", () => {
    const created = applyControlNote(
      "create",
      { title: " Roadmap ", content: "Ship F4", color: "emerald" },
      empty,
    );
    expect(created.changed).toBe(true);
    expect(created.snapshot.nodes[0]).toMatchObject({
      id: "node-1",
      type: "note",
      data: { title: "Roadmap", content: "Ship F4", color: "emerald" },
    });

    const updated = applyControlNote("set", { id: "node-1", content: "Ship F5" }, created.snapshot);
    expect(updated.snapshot.nodes[0].data).toMatchObject({ content: "Ship F5" });
  });

  it("lists and reads notes without changing the snapshot", () => {
    const snapshot: CanvasSnapshot = {
      nodes: [
        {
          id: "note-1",
          type: "note",
          position: { x: 0, y: 0 },
          data: { title: "Title", content: "Body", color: "slate" },
        },
      ],
      edges: [],
    };
    const listed = applyControlNote("list", {}, snapshot);
    expect(listed.changed).toBe(false);
    expect(listed.result).toEqual([{ id: "note-1", title: "Title", content: "Body" }]);
    expect(applyControlNote("get", { id: "note-1" }, snapshot).result).toEqual({
      id: "note-1",
      title: "Title",
      content: "Body",
    });
    expect(applyControlNote("get", { id: "missing" }, snapshot).error).toBe("note not found");
  });
});

describe("control bridge", () => {
  it("persists spawned nodes before answering the control client", async () => {
    await renderBridge();
    const handler = handlers.get("control:create-terminal");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-1",
          workspaceId: "ws-1",
          params: { provider: "opencode", name: "Reviewer" },
        },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "canvas_save",
        expect.objectContaining({
          workspaceId: "ws-1",
          nodes: [
            expect.objectContaining({
              id: "node-1",
              kind: "agent",
              data: expect.objectContaining({ provider: "opencode", title: "Reviewer" }),
            }),
          ],
        }),
      ),
    );
    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-1",
      result: { workspaceId: "ws-1", nodeId: "node-1" },
    });
  });

  it("places spawned nodes near the current view center", async () => {
    const center = { x: 1000, y: 2000 };
    const expected = nextGridPosition([], center);
    setSpawnCenterResolver(() => center);

    try {
      await renderBridge();
      const handler = handlers.get("control:create-terminal");
      expect(handler).toBeDefined();

      act(() => {
        handler?.({
          payload: {
            requestId: "req-center",
            workspaceId: "ws-1",
            params: { name: "Smoke" },
          },
        });
      });

      await waitFor(() =>
        expect(invokeMock).toHaveBeenCalledWith(
          "canvas_save",
          expect.objectContaining({
            nodes: [
              expect.objectContaining({
                positionX: expected.x,
                positionY: expected.y,
              }),
            ],
          }),
        ),
      );
    } finally {
      setSpawnCenterResolver(null);
    }
  });

  it("falls back to a shell terminal when spawn params are missing", async () => {
    await renderBridge();
    const handler = handlers.get("control:create-terminal");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-malformed",
          workspaceId: "ws-1",
        },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "canvas_save",
        expect.objectContaining({
          workspaceId: "ws-1",
          nodes: [expect.objectContaining({ kind: "terminal" })],
        }),
      ),
    );
    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-malformed",
      result: { workspaceId: "ws-1", nodeId: "node-1" },
    });
  });

  it("rejects spawn requests for another workspace", async () => {
    await renderBridge();
    const handler = handlers.get("control:create-terminal");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-2",
          workspaceId: "other",
          params: {},
        },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("control_respond", {
        requestId: "req-2",
        error: {
          code: "workspace_mismatch",
          message: "the request workspace does not match the open workspace",
        },
      }),
    );
    expect(invokeMock).not.toHaveBeenCalledWith("canvas_save", expect.anything());
  });

  it("persists created edges before answering the control client", async () => {
    await renderBridge(withNodes);
    const handler = handlers.get("control:create-edge");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-edge",
          workspaceId: "ws-1",
          params: { source: "a", target: "b" },
        },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "canvas_save",
        expect.objectContaining({
          workspaceId: "ws-1",
          edges: [expect.objectContaining({ id: "node-1", sourceId: "a", targetId: "b" })],
        }),
      ),
    );
    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-edge",
      result: {
        workspaceId: "ws-1",
        edge: { id: "node-1", source: "a", target: "b" },
      },
    });
  });

  it("persists deleted edges before answering the control client", async () => {
    const snapshot: CanvasSnapshot = {
      ...withNodes,
      edges: [{ id: "edge-1", source: "a", target: "b" }],
    };
    await renderBridge(snapshot);
    const handler = handlers.get("control:delete-edge");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: { requestId: "req-delete", workspaceId: "ws-1", edgeId: "edge-1" },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "canvas_save",
        expect.objectContaining({ workspaceId: "ws-1", edges: [] }),
      ),
    );
    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-delete",
      result: { workspaceId: "ws-1", edgeId: "edge-1" },
    });
  });

  it("persists notes before answering the control client", async () => {
    await renderBridge();
    const handler = handlers.get("control:note");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-note",
          workspaceId: "ws-1",
          op: "create",
          params: { title: "Roadmap", content: "Ship F4", color: "slate" },
        },
      });
    });

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "canvas_save",
        expect.objectContaining({
          workspaceId: "ws-1",
          nodes: [
            expect.objectContaining({
              id: "node-1",
              kind: "note",
              data: expect.objectContaining({ title: "Roadmap", content: "Ship F4" }),
            }),
          ],
        }),
      ),
    );
    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-note",
      result: {
        workspaceId: "ws-1",
        note: { id: "node-1", title: "Roadmap", content: "Ship F4" },
      },
    });
  });

  it("applies back-to-back note events to the current store snapshot", async () => {
    await renderBridge();
    const handler = handlers.get("control:note");
    expect(handler).toBeDefined();

    act(() => {
      handler?.({
        payload: {
          requestId: "req-note-create",
          workspaceId: "ws-1",
          op: "create",
          params: { title: "Roadmap", content: "First", color: "slate" },
        },
      });
    });
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "control_respond",
        expect.objectContaining({ requestId: "req-note-create" }),
      ),
    );

    await act(async () => {
      handler?.({
        payload: {
          requestId: "req-note-update",
          workspaceId: "ws-1",
          op: "set",
          params: { id: "node-1", content: "Second" },
        },
      });
      await Promise.resolve();
    });

    expect(invokeMock).toHaveBeenCalledWith("control_respond", {
      requestId: "req-note-update",
      result: {
        workspaceId: "ws-1",
        note: { id: "node-1", title: "Roadmap", content: "Second" },
      },
    });
  });
});
