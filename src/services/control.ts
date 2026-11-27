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

export interface ControlCreateEdgeRequest {
  requestId: string;
  workspaceId: string;
  params: {
    source: string;
    target: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
  };
}

export interface ControlDeleteEdgeRequest {
  requestId: string;
  workspaceId: string;
  edgeId: string;
}

export type ControlNoteOperation = "list" | "get" | "set" | "create";

export interface ControlNoteParams {
  id?: string;
  content?: string | null;
  title?: string | null;
  color?: string | null;
}

export interface ControlNoteRequest {
  requestId: string;
  workspaceId: string;
  op: ControlNoteOperation;
  params: ControlNoteParams;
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

  onCreateEdge(handler: (request: ControlCreateEdgeRequest) => void): Promise<UnlistenFn> {
    return listen<ControlCreateEdgeRequest>("control:create-edge", (event) =>
      handler(event.payload),
    );
  }

  onDeleteEdge(handler: (request: ControlDeleteEdgeRequest) => void): Promise<UnlistenFn> {
    return listen<ControlDeleteEdgeRequest>("control:delete-edge", (event) =>
      handler(event.payload),
    );
  }

  onNote(handler: (request: ControlNoteRequest) => void): Promise<UnlistenFn> {
    return listen<ControlNoteRequest>("control:note", (event) => handler(event.payload));
  }
}

export const controlService = new ControlService();
