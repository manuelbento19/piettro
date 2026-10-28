import { invoke } from "@tauri-apps/api/core";

export class SettingsService {
  get<T = unknown>(key: string): Promise<T | null> {
    return invoke<T | null>("settings_get", { key });
  }

  set(key: string, value: unknown): Promise<void> {
    return invoke("settings_set", { key, value });
  }

  setActiveWorkspace(workspaceId: string | null): Promise<void> {
    return invoke("settings_set_active_workspace", { workspaceId });
  }
}

export const settingsService = new SettingsService();
