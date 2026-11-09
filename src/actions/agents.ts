import { MOCK_PROVIDERS } from "@/constants/agents";
import { agentService } from "@/services/agent";
import type { AgentsSetState } from "@/stores/agents";
import type { AgentLaunchConfig, AgentPreset } from "@/types/agent";

export interface AgentPresetInput {
  name: string;
  provider: string;
  config: AgentLaunchConfig;
}

export async function refreshProviders(setState: AgentsSetState): Promise<void> {
  setState((prev) => ({ ...prev!, refreshing: true }));
  await new Promise((resolve) => setTimeout(resolve, 600));
  setState((prev) => ({ ...prev!, providers: MOCK_PROVIDERS, refreshing: false }));
}

export async function loadAgentPresets(setState: AgentsSetState): Promise<AgentPreset[]> {
  const presets = await agentService.listPresets();
  setState((prev) => ({ ...prev!, presets }));
  return presets;
}

export async function createAgentPreset(
  setState: AgentsSetState,
  input: AgentPresetInput,
): Promise<AgentPreset> {
  const preset = await agentService.createPreset(input);
  setState((prev) => ({ ...prev!, presets: [...prev!.presets, preset] }));
  return preset;
}

export async function updateAgentPreset(
  setState: AgentsSetState,
  id: string,
  input: AgentPresetInput,
): Promise<AgentPreset> {
  const preset = await agentService.updatePreset({ id, ...input });
  setState((prev) => ({
    ...prev!,
    presets: prev!.presets.map((candidate) => (candidate.id === id ? preset : candidate)),
  }));
  return preset;
}

export async function removeAgentPreset(setState: AgentsSetState, id: string): Promise<void> {
  await agentService.deletePreset(id);
  setState((prev) => ({
    ...prev!,
    presets: prev!.presets.filter((preset) => preset.id !== id),
  }));
}
