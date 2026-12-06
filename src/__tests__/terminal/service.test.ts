import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock, channels } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  channels: [] as Array<{ onmessage?: (event: unknown) => void }>,
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
  Channel: class {
    onmessage?: (event: unknown) => void;

    constructor() {
      channels.push(this);
    }
  },
}));

import * as terminalService from "@/services/terminal";
import type { SessionInfo, TerminalEvent } from "@/types/terminal";

const session: SessionInfo = {
  id: "session-1",
  kind: "shell",
  program: "/bin/zsh",
  cwd: "/tmp/project",
  cols: 80,
  rows: 24,
  nodeId: "node-1",
};

beforeEach(() => {
  invokeMock.mockReset();
  channels.length = 0;
});

describe("terminal service", () => {
  it("starts a session with a channel and forwards events", async () => {
    invokeMock.mockResolvedValue(session);
    const onEvent = vi.fn<(event: TerminalEvent) => void>();

    const info = await terminalService.start(
      { kind: "shell", cols: 80, rows: 24, nodeId: "node-1" },
      onEvent,
    );

    expect(info).toBe(session);
    expect(invokeMock).toHaveBeenCalledWith("terminal_start", {
      spec: { kind: "shell", cols: 80, rows: 24, nodeId: "node-1" },
      onEvent: channels[0],
    });

    channels[0]?.onmessage?.({ event: "exit", data: { code: 0, signal: null } });
    expect(onEvent).toHaveBeenCalledWith({ event: "exit", data: { code: 0, signal: null } });
  });

  it("sends input and resizes using the backend argument names", async () => {
    invokeMock.mockResolvedValue(undefined);

    await terminalService.write("session-1", "ls\n");
    await terminalService.resize("session-1", 120, 40);

    expect(invokeMock).toHaveBeenNthCalledWith(1, "terminal_write", {
      sessionId: "session-1",
      data: "ls\n",
    });
    expect(invokeMock).toHaveBeenNthCalledWith(2, "terminal_resize", {
      sessionId: "session-1",
      cols: 120,
      rows: 40,
    });
  });

  it("kills and lists sessions", async () => {
    invokeMock.mockResolvedValueOnce(undefined).mockResolvedValueOnce([session]);

    await terminalService.kill("session-1");
    await expect(terminalService.list()).resolves.toEqual([session]);

    expect(invokeMock).toHaveBeenNthCalledWith(1, "terminal_kill", { sessionId: "session-1" });
    expect(invokeMock).toHaveBeenNthCalledWith(2, "terminal_list");
  });

  it("kills a session by node id", async () => {
    invokeMock.mockResolvedValue(undefined);

    await terminalService.killByNode("node-1");

    expect(invokeMock).toHaveBeenCalledWith("terminal_kill_by_node", { nodeId: "node-1" });
  });

  it("attaches to a live session by node id and forwards events", async () => {
    invokeMock.mockResolvedValue(session);
    const onEvent = vi.fn<(event: TerminalEvent) => void>();

    const info = await terminalService.attachByNode("node-1", onEvent);

    expect(info).toBe(session);
    expect(invokeMock).toHaveBeenCalledWith("terminal_attach_by_node", {
      nodeId: "node-1",
      onEvent: channels[0],
    });

    channels[0]?.onmessage?.({ event: "output", data: { bytes: [65] } });
    expect(onEvent).toHaveBeenCalledWith({ event: "output", data: { bytes: [65] } });
  });
});
