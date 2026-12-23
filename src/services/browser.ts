import { invoke } from "@tauri-apps/api/core";

export function openExternal(url: string): Promise<void> {
  return invoke("plugin:opener|open_url", { url });
}

export function previewUrl(url: string): Promise<string> {
  return invoke<string>("browser_preview_url", { url });
}
