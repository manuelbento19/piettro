import { invoke } from "@tauri-apps/api/core";

import type {
  AgentPreset,
  AgentPresetInput,
  PromptEntry,
  PromptInput,
  ProviderInfo,
} from "@/types/agent";

type UpdatePresetDTO = AgentPresetInput & {
  id: string;
};

export function listProviders(): Promise<ProviderInfo[]> {
  return invoke<ProviderInfo[]>("agent_list_providers");
}

export function listPresets(): Promise<AgentPreset[]> {
  return invoke<AgentPreset[]>("agent_preset_list");
}

export function createPreset({ name, provider, config }: AgentPresetInput): Promise<AgentPreset> {
  return invoke<AgentPreset>("agent_preset_create", { name, provider, config });
}

export function updatePreset({
  id,
  name,
  provider,
  config,
}: UpdatePresetDTO): Promise<AgentPreset> {
  return invoke<AgentPreset>("agent_preset_update", { id, name, provider, config });
}

export function deletePreset(id: string): Promise<void> {
  return invoke("agent_preset_delete", { id });
}

type UpdatePromptDTO = PromptInput & {
  id: string;
};

export function listPrompts(): Promise<PromptEntry[]> {
  return invoke<PromptEntry[]>("prompt_list");
}

export function createPrompt({ name, content }: PromptInput): Promise<PromptEntry> {
  return invoke<PromptEntry>("prompt_create", { name, content });
}

export function updatePrompt({ id, name, content }: UpdatePromptDTO): Promise<PromptEntry> {
  return invoke<PromptEntry>("prompt_update", { id, name, content });
}

export function deletePrompt(id: string): Promise<void> {
  return invoke("prompt_delete", { id });
}
