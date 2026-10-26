import { AGENT_ICON_COMPONENTS } from "@/constants/agents";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import { Bot, Terminal, type LucideIcon } from "lucide-react";

const CONFIG_AWARE_PROVIDERS = new Set(["opencode"]);

export function getAgentIcon(providerId: string | null | undefined): LucideIcon {
  if (!providerId) return Terminal;
  return AGENT_ICON_COMPONENTS[providerId] ?? Bot;
}

export function providerConsumesConfig(providerId: string): boolean {
  return CONFIG_AWARE_PROVIDERS.has(providerId);
}

export function presetAppliesTo(preset: AgentPreset, providerId: string): boolean {
  return preset.provider === providerId || providerConsumesConfig(providerId);
}

export function providerCommand(providers: ProviderInfo[], id: string | null): string {
  if (!id) return "zsh";
  return providers.find((provider) => provider.id === id)?.command ?? id;
}

export function getProviderName(providers: ProviderInfo[], id: string): string {
  return providers.find((provider) => provider.id === id)?.displayName ?? id;
}

export function sessionSummary(
  data: { provider?: string | null; presetId?: string; roleName?: string },
  providers: ProviderInfo[],
  presets: AgentPreset[],
): string {
  if (!data.provider) return "Shell";
  const preset = presets.find((candidate) => candidate.id === data.presetId);
  return [getProviderName(providers, data.provider), preset?.name, data.roleName?.trim()]
    .filter(Boolean)
    .join(" \u00b7 ");
}
