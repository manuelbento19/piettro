import { useState, type ReactNode } from "react";
import { Check, Info, Terminal, TriangleAlert, X } from "lucide-react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import {
  PRESET_DIALOG_CONTENT,
  PresetDialogFooter,
  PresetDialogHeader,
} from "@/components/drawers/preset/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { useAgentsStore } from "@/stores/agents";
import type { ProviderInfo } from "@/types/agent";

type Props = {
  provider: ProviderInfo;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

export function ProviderDetailsDialog({ provider, open: openProp, onOpenChange, children }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state } = useAgentsStore();

  const iconColor = PROVIDER_ICON_COLORS[provider.id];
  const presetCount = state.presets.filter((preset) => preset.provider === provider.id).length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(PRESET_DIALOG_CONTENT, "sm:max-w-[560px]")}
      >
        <PresetDialogHeader
          eyebrow="Providers"
          title={provider.displayName}
          description={
            provider.installed
              ? "Detected on this machine and ready to launch."
              : "Not detected on this machine."
          }
          icon={<AgentIcon provider={provider.id} className="size-5" />}
          iconColor={iconColor}
        />

        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/70 text-muted-foreground"
              style={iconColor ? { color: iconColor } : undefined}
            >
              <AgentIcon provider={provider.id} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{provider.displayName}</p>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    provider.installed ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                />
                <span className="truncate">{provider.installed ? "Installed" : "Not found"}</span>
                <span className="text-border">·</span>
                <span className="truncate font-mono text-[10px]">
                  {provider.command}
                  {provider.version ? ` · v${provider.version}` : ""}
                </span>
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-border/70 bg-card/60 px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
              {provider.id}
            </span>
          </div>

          {!provider.installed && (
            <div className="flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <TriangleAlert className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-medium text-amber-800 dark:text-amber-300">
                  Not installed
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-amber-700/85 dark:text-amber-300/75">
                  {provider.installHint || `Install ${provider.displayName} to use this provider.`}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Terminal className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Capabilities
              </p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Capability label="Interactive PTY" enabled={provider.capabilities.interactivePty} />
              <Capability label="Structured" enabled={provider.capabilities.structuredMessages} />
              <Capability label="Resume" enabled={provider.capabilities.resume} />
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Info className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Detection
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <DetailMeta label="Command" value={provider.command} mono />
              <DetailMeta
                label="Version"
                value={provider.version ? `v${provider.version}` : "Not detected"}
              />
              <DetailMeta
                label="Presets"
                value={`${presetCount} ${presetCount === 1 ? "preset" : "presets"}`}
              />
              <DetailMeta label="Provider ID" value={provider.id} mono />
            </div>
          </div>
        </div>

        <PresetDialogFooter>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Close
            </Button>
          </DialogClose>
        </PresetDialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Capability({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-card/40 p-2.5">
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-md border",
          enabled
            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            : "border-border/60 bg-muted/40 text-muted-foreground/60",
        )}
      >
        {enabled ? <Check className="size-3" /> : <X className="size-3" />}
      </span>
      <span className="text-[10px] leading-tight text-muted-foreground">{label}</span>
    </div>
  );
}

function DetailMeta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className={cn("mt-1 truncate text-[11px] text-foreground", mono && "font-mono")}>
        {value}
      </p>
    </div>
  );
}
