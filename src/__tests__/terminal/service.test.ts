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

import { terminalService } from "@/services/terminal";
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

const secondSession: SessionInfo = { ...session, id: "session-2", nodeId: "node-2" };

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

  it("reaps every live session, ignoring individual kill failures", async () => {
    invokeMock.mockImplementation((command: string, args?: { sessionId?: string }) => {
      if (command === "terminal_list") return Promise.resolve([session, secondSession]);
      if (args?.sessionId === "session-1") return Promise.reject(new Error("already gone"));
      return Promise.resolve(undefined);
    });

    await expect(terminalService.reapAll()).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenNthCalledWith(1, "terminal_list");
    expect(invokeMock).toHaveBeenNthCalledWith(2, "terminal_kill", { sessionId: "session-1" });
    expect(invokeMock).toHaveBeenNthCalledWith(3, "terminal_kill", { sessionId: "session-2" });
  });
});
