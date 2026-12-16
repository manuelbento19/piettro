import { invoke } from "@tauri-apps/api/core";

export const LAST_WORKSPACE_KEY = "lastOpenedWorkspaceId";
export const ANALYTICS_CONSENT_KEY = "analyticsConsent";

export function get<T = unknown>(key: string): Promise<T | null> {
  return invoke<T | null>("settings_get", { key });
}

export function set(key: string, value: unknown): Promise<void> {
  return invoke("settings_set", { key, value });
}

export function setActiveWorkspace(workspaceId: string | null): Promise<void> {
  return set(LAST_WORKSPACE_KEY, workspaceId);
}
