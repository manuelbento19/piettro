import { invoke } from "@tauri-apps/api/core";

import type { AgentLaunchConfig, AgentPreset, ProviderInfo } from "@/types/agent";

type CreatePresetDTO = {
  name: string;
  provider: string;
  config: AgentLaunchConfig;
};

type UpdatePresetDTO = CreatePresetDTO & {
  id: string;
};

export class AgentService {
  listProviders(): Promise<ProviderInfo[]> {
    return invoke<ProviderInfo[]>("agent_list_providers");
  }

  listPresets(): Promise<AgentPreset[]> {
    return invoke<AgentPreset[]>("agent_preset_list");
  }

  createPreset({ name, provider, config }: CreatePresetDTO): Promise<AgentPreset> {
    return invoke<AgentPreset>("agent_preset_create", { name, provider, config });
  }

  updatePreset({ id, name, provider, config }: UpdatePresetDTO): Promise<AgentPreset> {
    return invoke<AgentPreset>("agent_preset_update", { id, name, provider, config });
  }

  deletePreset(id: string): Promise<void> {
    return invoke("agent_preset_delete", { id });
  }
}

export const agentService = new AgentService();
