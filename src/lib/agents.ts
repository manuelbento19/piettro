import { AGENT_ICON_COMPONENTS } from "@/constants/agents";
import type { ProviderIconComponent } from "@/components/agents/provider-icons";
import type { AgentPreset, ProviderInfo, RoleSpec } from "@/types/agent";
import { Bot, Terminal } from "lucide-react";

const CONFIG_AWARE_PROVIDERS = new Set(["opencode", "copilot"]);

export function getAgentIcon(providerId: string | null | undefined): ProviderIconComponent {
  if (!providerId) return Terminal;
  return AGENT_ICON_COMPONENTS[providerId] ?? Bot;
}

export function providerConsumesConfig(providerId: string): boolean {
  return CONFIG_AWARE_PROVIDERS.has(providerId);
}

export function presetAppliesTo(preset: AgentPreset, providerId: string): boolean {
  return preset.provider === providerId || providerConsumesConfig(providerId);
}

export function getProviderName(providers: ProviderInfo[], id: string): string {
  return providers.find((provider) => provider.id === id)?.displayName ?? id;
}

export function roleFromData(data: { roleName?: string; roleText?: string }): RoleSpec | undefined {
  const instructions = typeof data.roleText === "string" ? data.roleText.trim() : "";
  if (!instructions) return undefined;
  return { name: typeof data.roleName === "string" ? data.roleName : "", instructions };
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
