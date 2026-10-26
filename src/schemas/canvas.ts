import { z } from "zod";

import { TERMINAL_FONTS, TERMINAL_THEME_IDS } from "@/constants/canvas";
import { WORKSPACE_COLOR_CHOICES, WORKSPACE_ICON_CHOICES } from "@/constants/workspace";
import { providerCommand } from "@/lib/agents";
import type { CanvasNodeData, CanvasNodeKind } from "@/types/canvas";
import type { ProviderInfo } from "@/types/agent";

export const configureNodeSchema = z.object({
  provider: z.string().nullable(),
  command: z.string().trim().max(200, "Keep the command under 200 characters."),
  title: z.string().trim().max(80, "Keep the name under 80 characters."),
  presetId: z.string(),
  roleName: z.string(),
  roleText: z.string().max(2000, "Keep the role under 2000 characters."),
  icon: z.enum(WORKSPACE_ICON_CHOICES),
  accent: z.enum(WORKSPACE_COLOR_CHOICES),
  theme: z.enum(TERMINAL_THEME_IDS),
  font: z.enum(TERMINAL_FONTS),
});

export type ConfigureNodeValues = z.infer<typeof configureNodeSchema>;

export function configureNodeDefaults(
  data: CanvasNodeData,
  providers: ProviderInfo[],
): ConfigureNodeValues {
  const provider = data?.provider ?? (providers.find((candidate) => candidate.installed)?.id ?? providers[0]?.id ?? null);

  return {
    provider,
    command: data.command ?? providerCommand(providers, provider),
    title: data.title ?? "",
    presetId: data.presetId ?? "",
    roleName: data.roleName ?? "",
    roleText: data.roleText ?? "",
    icon: data.icon ?? "terminal",
    accent: data.accent ?? "cobalt",
    theme: data.theme ?? "system",
    font: TERMINAL_FONTS.includes(data.font as (typeof TERMINAL_FONTS)[number])
      ? (data.font as (typeof TERMINAL_FONTS)[number])
      : TERMINAL_FONTS[0],
  };
}
