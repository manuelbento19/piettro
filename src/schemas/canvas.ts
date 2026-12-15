import { z } from "zod";

import { TERMINAL_FONTS, TERMINAL_THEME_IDS } from "@/constants/canvas";
import { WORKSPACE_COLOR_CHOICES, WORKSPACE_ICON_CHOICES } from "@/constants/workspace";
import type { CanvasNodeData, TerminalTheme } from "@/types/canvas";
import type { ProviderInfo } from "@/types/agent";

export const configureNodeSchema = z.object({
  provider: z.string().nullable(),
  title: z.string().trim().max(80, "Keep the name under 80 characters."),
  presetId: z.string(),
  roleName: z.string().trim().max(60, "Keep the role name under 60 characters."),
  roleText: z.string().max(8000, "Keep the responsibility under 8000 characters."),
  promptIds: z.array(z.string()),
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
  const provider =
    data?.provider ??
    providers.find((candidate) => candidate.installed)?.id ??
    providers[0]?.id ??
    null;

  return {
    provider,
    title: data.title ?? "",
    presetId: data.presetId ?? "",
    roleName: data.roleName ?? "",
    roleText: data.roleText ?? "",
    promptIds: Array.isArray(data.promptIds) ? data.promptIds : [],
    icon: data.icon ?? "terminal",
    accent: data.accent ?? "cobalt",
    theme: TERMINAL_THEME_IDS.includes(data.theme as TerminalTheme)
      ? (data.theme as TerminalTheme)
      : "system",
    font: TERMINAL_FONTS.includes(data.font as (typeof TERMINAL_FONTS)[number])
      ? (data.font as (typeof TERMINAL_FONTS)[number])
      : TERMINAL_FONTS[0],
  };
}
