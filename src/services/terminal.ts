import { Channel, invoke } from "@tauri-apps/api/core";

import type { SessionInfo, TerminalEvent, TerminalSpec } from "@/types/terminal";

export class TerminalService {
  start(spec: TerminalSpec, onEvent: (event: TerminalEvent) => void): Promise<SessionInfo> {
    const channel = new Channel<TerminalEvent>();
    channel.onmessage = onEvent;
    return invoke<SessionInfo>("terminal_start", { spec, onEvent: channel });
  }

  attachByNode(nodeId: string, onEvent: (event: TerminalEvent) => void): Promise<SessionInfo> {
    const channel = new Channel<TerminalEvent>();
    channel.onmessage = onEvent;
    return invoke<SessionInfo>("terminal_attach_by_node", { nodeId, onEvent: channel });
  }

  write(sessionId: string, data: string): Promise<void> {
    return invoke("terminal_write", { sessionId, data });
  }

  resize(sessionId: string, cols: number, rows: number): Promise<void> {
    return invoke("terminal_resize", { sessionId, cols, rows });
  }

  kill(sessionId: string): Promise<void> {
    return invoke("terminal_kill", { sessionId });
  }

  list(): Promise<SessionInfo[]> {
    return invoke<SessionInfo[]>("terminal_list");
  }
}

export const terminalService = new TerminalService();
