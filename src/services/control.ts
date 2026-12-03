import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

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

interface ControlErrorPayload {
  code: string;
  message: string;
}

interface ControlRespondPayload {
  result?: unknown;
  error?: ControlErrorPayload;
}

function onControlEvent<T>(event: string, handler: (request: T) => void): Promise<UnlistenFn> {
  return listen<T>(event, (payload) => handler(payload.payload));
}

export function respond(requestId: string, payload: ControlRespondPayload): Promise<void> {
  return invoke("control_respond", { requestId, ...payload });
}

export function onSnapshot(
  handler: (request: ControlSnapshotRequest) => void,
): Promise<UnlistenFn> {
  return onControlEvent("control:snapshot", handler);
}

export function onCreateTerminal(
  handler: (request: ControlCreateTerminalRequest) => void,
): Promise<UnlistenFn> {
  return onControlEvent("control:create-terminal", handler);
}

export function onCreateEdge(
  handler: (request: ControlCreateEdgeRequest) => void,
): Promise<UnlistenFn> {
  return onControlEvent("control:create-edge", handler);
}

export function onDeleteEdge(
  handler: (request: ControlDeleteEdgeRequest) => void,
): Promise<UnlistenFn> {
  return onControlEvent("control:delete-edge", handler);
}

export function onNote(handler: (request: ControlNoteRequest) => void): Promise<UnlistenFn> {
  return onControlEvent("control:note", handler);
}
