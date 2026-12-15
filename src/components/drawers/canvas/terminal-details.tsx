import { useState, type ReactNode } from "react";
import { LockKeyhole, Trash2, UserRound, Workflow } from "lucide-react";
import { cn } from "cn";

import { NodeGlyph } from "@/components/canvas/partials/node-glyph";
import { DetailCard } from "@/components/drawers/detail";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { TERMINAL_THEMES } from "@/constants/canvas";
import { getProviderName, providerConsumesConfig, resolvePromptEntries } from "@/lib/agents";
import { nodeIconColor } from "@/lib/canvas";
import {
  terminalAccentHex,
  terminalCommand,
  terminalDescription,
  terminalIsAgent,
  terminalKindLabel,
  terminalTitle,
  type TerminalLike,
} from "@/lib/terminals";
import { useAgentsStore } from "@/stores/agents";

type Props = {
  terminal: TerminalLike;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenCanvas?: () => void;
  onDelete?: () => void;
  children?: ReactNode;
};

export function TerminalDetailsDialog({
  terminal,
  open: openProp,
  onOpenChange,
  onOpenCanvas,
  onDelete,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state } = useAgentsStore();

  const provider = terminal.data.provider ?? null;
  const providerInfo = provider
    ? (state.providers.find((candidate) => candidate.id === provider) ?? null)
    : null;
  const providerName = provider ? getProviderName(state.providers, provider) : "System shell";
  const configAware = provider ? providerConsumesConfig(provider) : false;
  const selectedPreset =
    state.presets.find((candidate) => candidate.id === terminal.data.presetId) ?? null;
  const isAgent = terminalIsAgent(terminal);
  const accentHex = terminalAccentHex(terminal);
  const iconColor = provider
    ? (PROVIDER_ICON_COLORS[provider] ?? nodeIconColor(accentHex))
    : nodeIconColor(accentHex);
  const command = terminalCommand(terminal, state.providers);
  const version = providerInfo?.version ? ` · v${providerInfo.version}` : "";
  const statusLabel = !isAgent
    ? "Ready"
    : !provider
      ? "Not configured"
      : providerInfo?.installed
        ? "Installed"
        : "Not found";
  const statusDot =
    !isAgent || (provider && providerInfo?.installed)
      ? "bg-emerald-500"
      : provider
        ? "bg-amber-500"
        : "bg-muted-foreground/40";
  const themeLabel =
    TERMINAL_THEMES.find((candidate) => candidate.id === terminal.data.theme)?.label ?? "System";
  const font = terminal.data.font?.trim() || "System default mono";
  const accentLabel = terminal.data.accent
    ? terminal.data.accent.charAt(0).toUpperCase() + terminal.data.accent.slice(1)
    : "Default";
  const model = configAware ? terminal.data.model?.trim() : "";
  const agent = configAware ? terminal.data.agent?.trim() : "";
  const roleName = terminal.data.roleName?.trim() ?? "";
  const roleText = terminal.data.roleText?.trim() ?? "";
  const promptIds = Array.isArray(terminal.data.promptIds) ? terminal.data.promptIds : [];
  const selectedPrompts = resolvePromptEntries(promptIds, state.prompts);
  const missingPromptCount = promptIds.filter(
    (id) => !state.prompts.some((prompt) => prompt.id === id),
  ).length;

  const handleOpenCanvas = () => {
    setOpen(false);
    onOpenCanvas?.();
  };

  const handleDelete = () => {
    setOpen(false);
    onDelete?.();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[560px]")}
      >
        <DrawerDialogHeader
          eyebrow={isAgent ? "Agents" : "Terminals"}
          title={terminalTitle(terminal)}
          description={terminalDescription(terminal, state.providers, state.presets)}
          icon={
            <NodeGlyph
              provider={provider}
              kind={terminal.type}
              icon={terminal.data.icon}
              className="size-5"
            />
          }
          iconColor={iconColor}
        />

        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/70"
              style={{ color: iconColor }}
            >
              <NodeGlyph
                provider={provider}
                kind={terminal.type}
                icon={terminal.data.icon}
                className="size-5"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{terminalTitle(terminal)}</p>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className={cn("size-1.5 shrink-0 rounded-full", statusDot)} />
                <span className="truncate">{statusLabel}</span>
                <span className="text-border">·</span>
                <span className="truncate font-mono text-[10px]">
                  {command}
                  {version}
                </span>
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] uppercase",
                isAgent
                  ? "border-primary/25 bg-primary/10 text-primary"
                  : "border-border/70 bg-card/60 text-muted-foreground",
              )}
            >
              {terminalKindLabel(terminal)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <DetailCard label="Preset" value={selectedPreset?.name} fallback="None" />
            <DetailCard
              label="Model"
              value={model}
              fallback={configAware ? "Default" : provider ? "Ignored" : "Not used"}
            />
            <DetailCard
              label="Agent"
              value={agent}
              fallback={configAware ? "Default" : provider ? "Ignored" : "Not used"}
            />
            <DetailCard label="Theme" value={themeLabel} fallback="System" />
            <DetailCard label="Font" value={font} fallback="System default mono" />
            <DetailCard label="Accent" value={accentLabel} fallback="Default" />
          </div>

          {isAgent && (roleName || roleText || promptIds.length > 0) ? (
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <div className="flex items-center gap-2">
                <UserRound className="size-3.5 text-muted-foreground" />
                <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                  Role
                </p>
              </div>
              <p className="mt-2 text-[12px] font-medium">
                {roleName || selectedPrompts[0]?.name || "Custom role"}
              </p>
              {roleText ? (
                <p className="mt-1 line-clamp-4 text-[11px] leading-relaxed text-muted-foreground">
                  {roleText}
                </p>
              ) : null}
              {promptIds.length > 0 ? (
                <div className="mt-3 border-t border-border/60 pt-2.5">
                  <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                    Prompt vault
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedPrompts.map((prompt) => (
                      <span
                        key={prompt.id}
                        className="max-w-full truncate rounded-full border border-border/70 bg-card/60 px-2 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {prompt.name}
                      </span>
                    ))}
                    {missingPromptCount > 0 ? (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-700 dark:text-amber-400">
                        {missingPromptCount} unavailable
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <LockKeyhole className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Command
              </p>
            </div>
            <p className="mt-2 truncate font-mono text-[11px] text-foreground">
              {command}
              {version}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {provider
                ? `${providerName} defines this command. Piettro never runs arbitrary commands.`
                : "This terminal opens your system shell in this workspace."}
            </p>
          </div>
        </div>

        <DrawerDialogFooter>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={handleDelete}
            >
              <Trash2 />
              {isAgent ? "Delete agent" : "Delete terminal"}
            </Button>
          ) : null}
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Close
            </Button>
          </DialogClose>
          {onOpenCanvas ? (
            <Button type="button" className="h-8 px-4" onClick={handleOpenCanvas}>
              <Workflow />
              Open on canvas
            </Button>
          ) : null}
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
