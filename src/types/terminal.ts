import type { AgentLaunchConfig } from "@/types/agent";

export type SessionKind = "shell" | "agent";

export interface TerminalSpec {
  kind: SessionKind;
  provider?: string;
  config?: AgentLaunchConfig;
  cwd?: string;
  nodeId?: string;
  cols: number;
  rows: number;
}

export type TerminalEvent =
  | { event: "output"; data: { bytes: number[] } }
  | { event: "exit"; data: { code: number | null; signal: string | null } }
  | { event: "error"; data: { message: string } };

export interface SessionInfo {
  id: string;
  kind: string;
  program: string;
  cwd: string;
  cols: number;
  rows: number;
  nodeId?: string;
}
