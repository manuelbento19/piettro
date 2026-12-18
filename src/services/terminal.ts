import { Channel, invoke } from "@tauri-apps/api/core";

import type { RoleSpec } from "@/types/agent";
import type { SessionInfo, TerminalEvent, TerminalSpec } from "@/types/terminal";

export function start(
  spec: TerminalSpec,
  onEvent: (event: TerminalEvent) => void,
): Promise<SessionInfo> {
  const channel = new Channel<TerminalEvent>();
  channel.onmessage = onEvent;
  return invoke<SessionInfo>("terminal_start", { spec, onEvent: channel });
}

export function attachByNode(
  nodeId: string,
  onEvent: (event: TerminalEvent) => void,
): Promise<SessionInfo> {
  const channel = new Channel<TerminalEvent>();
  channel.onmessage = onEvent;
  return invoke<SessionInfo>("terminal_attach_by_node", { nodeId, onEvent: channel });
}

export function write(sessionId: string, data: string): Promise<void> {
  return invoke("terminal_write", { sessionId, data });
}

export function resize(sessionId: string, cols: number, rows: number): Promise<void> {
  return invoke("terminal_resize", { sessionId, cols, rows });
}

export function kill(sessionId: string): Promise<void> {
  return invoke("terminal_kill", { sessionId });
}

export function killByNode(nodeId: string): Promise<void> {
  return invoke("terminal_kill_by_node", { nodeId });
}

export async function killByNodes(nodeIds: string | string[]): Promise<void> {
  const ids = typeof nodeIds === "string" ? [nodeIds] : nodeIds;
  await Promise.all(ids.map((id) => killByNode(id).catch(() => {})));
}

export function list(): Promise<SessionInfo[]> {
  return invoke<SessionInfo[]>("terminal_list");
}

export function syncRole(nodeId: string, role?: RoleSpec): Promise<{ live: boolean }> {
  return invoke<{ live: boolean }>("terminal_sync_role", { nodeId, role: role ?? null });
}
