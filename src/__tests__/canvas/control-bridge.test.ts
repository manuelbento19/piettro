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
import { createControlNode } from "@/lib/control";
import type { CanvasSnapshot } from "@/types/canvas";

const empty: CanvasSnapshot = { nodes: [], edges: [] };

async function renderBridge() {
  render(createElement(ControlBridge, { workspaceId: "ws-1" }));
  await waitFor(() => expect(handlers.has("control:create-terminal")).toBe(true));
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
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
});
