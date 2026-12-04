import { useState, type ReactNode } from "react";
import { Clock3, Pencil, Trash2 } from "lucide-react";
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
import { getProviderName, providerConsumesConfig } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import type { AgentPreset } from "@/types/agent";

type Props = {
  preset: AgentPreset;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  children?: ReactNode;
};

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : DATE_FORMATTER.format(date);
}

export function PresetDetailsDialog({
  preset,
  open: openProp,
  onOpenChange,
  onEdit,
  onDelete,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state } = useAgentsStore();

  const provider = state.providers.find((candidate) => candidate.id === preset.provider);
  const providerName = getProviderName(state.providers, preset.provider);
  const configAware = providerConsumesConfig(preset.provider);
  const iconColor = PROVIDER_ICON_COLORS[preset.provider];
  const model = configAware ? preset.config.model?.trim() : "";
  const agent = configAware ? preset.config.agent?.trim() : "";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(PRESET_DIALOG_CONTENT, "sm:max-w-[560px]")}
      >
        <PresetDialogHeader
          eyebrow="Presets"
          title={preset.name}
          description={`Saved launch configuration for ${providerName}.`}
          icon={<AgentIcon provider={preset.provider} className="size-5" />}
          iconColor={iconColor}
        />

        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/70 text-muted-foreground"
              style={iconColor ? { color: iconColor } : undefined}
            >
              <AgentIcon provider={preset.provider} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{preset.name}</p>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    provider?.installed ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                />
                <span className="truncate">{provider?.installed ? "Installed" : "Not found"}</span>
                <span className="text-border">·</span>
                <span className="truncate font-mono text-[10px]">
                  {provider?.command ?? preset.provider}
                  {provider?.version ? ` · v${provider.version}` : ""}
                </span>
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] uppercase",
                configAware
                  ? "border-primary/25 bg-primary/10 text-primary"
                  : "border-border/70 bg-card/60 text-muted-foreground",
              )}
            >
              {configAware ? "config-aware" : "defaults"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <DetailCard
              label="Model"
              value={model}
              fallback={configAware ? "Default" : "Ignored"}
            />
            <DetailCard
              label="Agent"
              value={agent}
              fallback={configAware ? "Default" : "Ignored"}
            />
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {configAware
              ? "Model and agent are passed to the provider when a terminal starts."
              : `${providerName} keeps its own launch defaults.`}
          </p>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Clock3 className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Timeline
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <DetailMeta label="Created" value={formatDate(preset.createdAt)} />
              <DetailMeta label="Last updated" value={formatDate(preset.updatedAt)} />
            </div>
          </div>
        </div>

        <PresetDialogFooter>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 />
              Delete
            </Button>
          ) : null}
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Close
            </Button>
          </DialogClose>
          {onEdit ? (
            <Button type="button" className="h-8 px-4" onClick={onEdit}>
              <Pencil />
              Edit preset
            </Button>
          ) : null}
        </PresetDialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailCard({
  label,
  value,
  fallback,
}: {
  label: string;
  value?: string;
  fallback: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/40 p-3">
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 truncate text-[12px]",
          value ? "font-mono text-[11px] text-foreground" : "text-muted-foreground",
        )}
      >
        {value || fallback}
      </p>
    </div>
  );
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-[11px] text-foreground">{value}</p>
    </div>
  );
}
