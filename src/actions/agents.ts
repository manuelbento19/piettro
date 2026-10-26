import { MOCK_PROVIDERS } from "@/constants/agents";
import { generateRandomId } from "@/lib/utils";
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

export function createAgentPreset(setState: AgentsSetState, input: AgentPresetInput): AgentPreset {
  const now = new Date().toISOString();
  const preset: AgentPreset = {
    id: generateRandomId(),
    name: input.name,
    provider: input.provider,
    config: input.config,
    createdAt: now,
    updatedAt: now,
  };
  setState((prev) => ({ ...prev!, presets: [...prev!.presets, preset] }));
  return preset;
}

export function updateAgentPreset(
  setState: AgentsSetState,
  id: string,
  input: AgentPresetInput,
): void {
  setState((prev) => ({
    ...prev!,
    presets: prev!.presets.map((preset) =>
      preset.id === id
        ? {
            ...preset,
            name: input.name,
            provider: input.provider,
            config: input.config,
            updatedAt: new Date().toISOString(),
          }
        : preset,
    ),
  }));
}

export function removeAgentPreset(setState: AgentsSetState, id: string): void {
  setState((prev) => ({
    ...prev!,
    presets: prev!.presets.filter((preset) => preset.id !== id),
  }));
}
