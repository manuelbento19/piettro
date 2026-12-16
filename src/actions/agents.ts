import { capture, log } from "@/lib/analytics";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import * as agentService from "@/services/agent";
import type { AgentsSetState } from "@/stores/agents";
import type {
  AgentPreset,
  AgentPresetInput,
  PromptEntry,
  PromptInput,
  ProviderInfo,
} from "@/types/agent";

export async function loadProviders(setState: AgentsSetState): Promise<ProviderInfo[]> {
  const providers = await agentService.listProviders();
  setState((prev) => ({ ...prev!, providers }));
  return providers;
}

export async function refreshProviders(setState: AgentsSetState): Promise<void> {
  setState((prev) => ({ ...prev!, refreshing: true }));
  try {
    await loadProviders(setState);
  } finally {
    setState((prev) => ({ ...prev!, refreshing: false }));
  }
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
  capture(ANALYTICS_EVENTS.agentPresetCreated);
  log("info", "agent preset created");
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

export async function loadPrompts(setState: AgentsSetState): Promise<PromptEntry[]> {
  const prompts = await agentService.listPrompts();
  setState((prev) => ({ ...prev!, prompts }));
  return prompts;
}

export async function createPrompt(
  setState: AgentsSetState,
  input: PromptInput,
): Promise<PromptEntry> {
  const prompt = await agentService.createPrompt(input);
  setState((prev) => ({ ...prev!, prompts: [...prev!.prompts, prompt] }));
  capture(ANALYTICS_EVENTS.promptCreated);
  return prompt;
}

export async function updatePrompt(
  setState: AgentsSetState,
  id: string,
  input: PromptInput,
): Promise<PromptEntry> {
  const prompt = await agentService.updatePrompt({ id, ...input });
  setState((prev) => ({
    ...prev!,
    prompts: prev!.prompts.map((candidate) => (candidate.id === id ? prompt : candidate)),
  }));
  return prompt;
}

export async function removePrompt(setState: AgentsSetState, id: string): Promise<void> {
  await agentService.deletePrompt(id);
  setState((prev) => ({
    ...prev!,
    prompts: prev!.prompts.filter((prompt) => prompt.id !== id),
  }));
}
