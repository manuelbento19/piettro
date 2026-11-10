import { invoke } from "@tauri-apps/api/core";

export const LAST_WORKSPACE_KEY = "lastOpenedWorkspaceId";

export class SettingsService {
  get<T = unknown>(key: string): Promise<T | null> {
    return invoke<T | null>("settings_get", { key });
  }

  set(key: string, value: unknown): Promise<void> {
    return invoke("settings_set", { key, value });
  }

  setActiveWorkspace(workspaceId: string | null): Promise<void> {
    return this.set(LAST_WORKSPACE_KEY, workspaceId);
  }
}

export const settingsService = new SettingsService();
