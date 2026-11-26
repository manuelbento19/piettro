import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import type { CanvasSnapshot } from "@/types/canvas";

export interface ControlSnapshotRequest {
  requestId: string;
  workspaceId: string;
}

export interface ControlCreateTerminalRequest {
  requestId: string;
  workspaceId: string;
  params: {
    provider?: string | null;
    name?: string | null;
  };
}

export interface ControlErrorPayload {
  code: string;
  message: string;
}

export interface ControlRespondPayload {
  result?: unknown;
  error?: ControlErrorPayload;
}

export interface ControlSnapshotResult {
  workspaceId: string;
  snapshot: CanvasSnapshot;
}

export class ControlService {
  respond(requestId: string, payload: ControlRespondPayload): Promise<void> {
    return invoke("control_respond", { requestId, ...payload });
  }

  onSnapshot(handler: (request: ControlSnapshotRequest) => void): Promise<UnlistenFn> {
    return listen<ControlSnapshotRequest>("control:snapshot", (event) => handler(event.payload));
  }

  onCreateTerminal(handler: (request: ControlCreateTerminalRequest) => void): Promise<UnlistenFn> {
    return listen<ControlCreateTerminalRequest>("control:create-terminal", (event) =>
      handler(event.payload),
    );
  }
}

export const controlService = new ControlService();
