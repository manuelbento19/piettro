import { AGENT_ICON_COMPONENTS } from "@/constants/agents";
import type { ProviderIconComponent } from "@/components/agents/provider-icons";
import type { AgentPreset, PromptEntry, ProviderInfo, RoleSpec } from "@/types/agent";
import { Bot, Terminal } from "lucide-react";

const CONFIG_AWARE_PROVIDERS = new Set(["opencode", "copilot"]);
const MAX_ROLE_NAME_CHARS = 60;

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

export function mergePromptIds(
  existing: string[] | undefined,
  additions: string[] | undefined,
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const id of [...(existing ?? []), ...(additions ?? [])]) {
    if (typeof id !== "string" || !id || seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged;
}

export function resolvePromptEntries(
  promptIds: string[] | undefined,
  prompts: PromptEntry[],
): PromptEntry[] {
  if (!Array.isArray(promptIds) || promptIds.length === 0) return [];
  const byId = new Map(prompts.map((prompt) => [prompt.id, prompt]));
  const seen = new Set<string>();
  const resolved: PromptEntry[] = [];
  for (const id of promptIds) {
    if (seen.has(id)) continue;
    const prompt = byId.get(id);
    if (!prompt) continue;
    seen.add(id);
    resolved.push(prompt);
  }
  return resolved;
}

export function composeRoleInstructions(
  roleText: string | undefined,
  prompts: PromptEntry[],
): string {
  const parts: string[] = [];
  const text = typeof roleText === "string" ? roleText.trim() : "";
  if (text) parts.push(text);
  for (const prompt of prompts) {
    const content = prompt.content.trim();
    if (!content) continue;
    const name = prompt.name.trim() || "Prompt";
    parts.push(`## ${name}\n\n${content}`);
  }
  return parts.join("\n\n");
}

export function roleFromData(
  data: { roleName?: string; roleText?: string; promptIds?: string[] },
  prompts: PromptEntry[] = [],
): RoleSpec | undefined {
  const selected = resolvePromptEntries(data.promptIds, prompts);
  const instructions = composeRoleInstructions(data.roleText, selected);
  if (!instructions) return undefined;
  const roleName = typeof data.roleName === "string" ? data.roleName.trim() : "";
  const fallbackName = selected[0]
    ? Array.from(selected[0].name.trim()).slice(0, MAX_ROLE_NAME_CHARS).join("")
    : "";
  return { name: roleName || fallbackName || "", instructions };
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
