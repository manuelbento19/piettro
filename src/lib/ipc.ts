import { invoke } from "@tauri-apps/api/core";

import type { Workspace, WorkspaceColor, WorkspaceIcon } from "@/types/ipc";

export function listWorkspaces(): Promise<Workspace[]> {
  return invoke<Workspace[]>("workspace_list");
}

export function createWorkspace(
  name: string,
  projectPath: string,
  icon?: WorkspaceIcon | null,
  color?: WorkspaceColor | null,
): Promise<Workspace> {
  return invoke<Workspace>("workspace_create", {
    name,
    projectPath,
    icon: icon ?? null,
    color: color ?? null,
  });
}

export function renameWorkspace(id: string, name: string): Promise<Workspace> {
  return invoke<Workspace>("workspace_rename", { id, name });
}

export function openWorkspace(id: string): Promise<Workspace> {
  return invoke<Workspace>("workspace_open", { id });
}

export function setWorkspaceViewport(
  id: string,
  x: number,
  y: number,
  zoom: number,
): Promise<void> {
  return invoke("workspace_set_viewport", { id, x, y, zoom });
}

export function deleteWorkspace(id: string): Promise<void> {
  return invoke("workspace_delete", { id });
}

export interface IpcError {
  code: string;
  message: string;
}

export function isIpcError(value: unknown): value is IpcError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof (value as IpcError).code === "string" &&
    typeof (value as IpcError).message === "string"
  );
}

export function errorMessage(value: unknown): string {
  if (isIpcError(value)) return value.message;
  if (value instanceof Error) return value.message;
  return String(value);
}

export function getSetting<T = unknown>(key: string): Promise<T | null> {
  return invoke<T | null>("settings_get", { key });
}

export function setSetting(key: string, value: unknown): Promise<void> {
  return invoke("settings_set", { key, value });
}

export function setActiveWorkspace(workspaceId: string | null): Promise<void> {
  return invoke("settings_set_active_workspace", { workspaceId });
}
