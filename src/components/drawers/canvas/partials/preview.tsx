import { useEffect, useState, type ReactNode } from "react";
import { Bot } from "lucide-react";
import { useWatch, type Control } from "react-hook-form";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { TERMINAL_THEMES } from "@/constants/canvas";
import { WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import { resolveTerminalTheme, type ResolvedTheme } from "@/lib/terminal-theme";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import { useThemeStore } from "@/stores/theme";
import type { AgentPreset, ProviderInfo } from "@/types/agent";

type Props = {
  control: Control<ConfigureNodeValues>;
  providers: ProviderInfo[];
  presets: AgentPreset[];
  kind: "terminal" | "agent";
  fallbackTitle: string;
};

export function ConfigPreview({ control, providers, presets, kind, fallbackTitle }: Props) {
  const provider = useWatch({ control, name: "provider" }) ?? null;
  const title = useWatch({ control, name: "title" });
  const icon = useWatch({ control, name: "icon" });
  const accent = useWatch({ control, name: "accent" });
  const theme = useWatch({ control, name: "theme" });
  const font = useWatch({ control, name: "font" });
  const presetId = useWatch({ control, name: "presetId" });
  const roleName = useWatch({ control, name: "roleName" });
  const resolvedTheme = useAppResolvedTheme();

  const selectedProvider = providers.find((candidate) => candidate.id === provider) ?? null;
  const selectedPreset = presets.find((candidate) => candidate.id === presetId) ?? null;
  const displayTitle = title.trim() || selectedProvider?.displayName || fallbackTitle;
  const accentHex = WORKSPACE_COLOR_HEX[accent];
  const palette = resolveTerminalTheme(theme, resolvedTheme);
  const foreground = palette.theme.foreground ?? "#ffffff";
  const command = selectedProvider?.command ?? "shell";
  const themeLabel = TERMINAL_THEMES.find((candidate) => candidate.id === theme)?.label ?? "System";
  const fontFamily =
    font && font !== "System default mono"
      ? `"${font}", "Geist Mono", Menlo, monospace`
      : '"Geist Mono", Menlo, monospace';
  const summary = sessionSummary({ provider, presetId, roleName }, providers, presets);

  const glyph: ReactNode = provider ? (
    <AgentIcon provider={provider} className="size-3.5" style={{ color: accentHex }} />
  ) : kind === "agent" ? (
    <Bot className="size-3.5" style={{ color: accentHex }} />
  ) : (
    <WorkspaceGlyph icon={icon} className="size-3.5" style={{ color: accentHex }} />
  );

  return (
    <aside className="hidden min-h-0 flex-col gap-3 overflow-y-auto border-l border-border/70 bg-muted/20 p-4 sm:flex">
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        Live preview
      </p>

      <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-[0_18px_36px_-28px_rgba(0,0,0,0.8)]">
        <div className="h-[3px]" style={{ backgroundColor: accentHex }} />
        <div
          className="flex h-8 items-center gap-2 border-b border-border/70 px-2.5"
          style={{
            backgroundColor: `color-mix(in oklab, ${accentHex} 18%, ${palette.background})`,
          }}
        >
          {glyph}
          <p
            className="min-w-0 flex-1 truncate text-[11px] font-medium"
            style={{ color: foreground }}
          >
            {displayTitle}
          </p>
          <span
            className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[8px] tracking-[0.12em] uppercase"
            style={{
              borderColor: `color-mix(in srgb, ${foreground} 14%, transparent)`,
              color: `color-mix(in srgb, ${foreground} 62%, transparent)`,
            }}
          >
            preview
          </span>
        </div>
        <div
          className="flex min-h-[112px] flex-col gap-2 p-3 font-mono text-[10px] leading-relaxed"
          style={{ backgroundColor: palette.background, color: foreground, fontFamily }}
        >
          <p className="truncate">
            <span style={{ color: palette.theme.green }}>&gt;</span>{" "}
            <span style={{ color: palette.theme.cyan }}>~</span>{" "}
            <span style={{ color: palette.theme.magenta }}>$</span> {command}
          </p>
          <p className="truncate opacity-60">{summary || "Shell"}</p>
          <p className="truncate opacity-45">
            {selectedProvider?.installed === false ? "Provider not installed" : "Session ready"}
          </p>
          <p className="mt-auto flex items-center gap-1">
            <span style={{ color: palette.theme.green }}>&gt;</span>
            <span
              className="inline-block h-3 w-1.5 animate-pulse align-middle"
              style={{ backgroundColor: foreground }}
            />
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Chip label={themeLabel} />
        <Chip label={font} />
        {selectedPreset ? <Chip label={selectedPreset.name} /> : null}
        {roleName.trim() ? <Chip label={roleName.trim()} /> : null}
      </div>

      <p className="mt-auto text-[10px] leading-relaxed text-muted-foreground">
        This preview follows the agent, theme, font, and accent you choose.
      </p>
    </aside>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <span
      className={cn(
        "max-w-full truncate rounded-full border border-border/70 bg-card/60 px-2 py-0.5",
        "font-mono text-[9px] text-muted-foreground",
      )}
    >
      {label}
    </span>
  );
}

function useAppResolvedTheme(): ResolvedTheme {
  const appTheme = useThemeStore((state) => state.theme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );

  useEffect(() => {
    if (appTheme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTheme(query.matches ? "dark" : "light");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [appTheme]);

  return appTheme === "system" ? systemTheme : appTheme;
}
