import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { getProviderName, providerConsumesConfig } from "@/lib/agents";
import type { AgentPresetValues } from "@/schemas/agent";
import type { ProviderInfo } from "@/types/agent";

type Props = {
  form: UseFormReturn<AgentPresetValues>;
  providers: ProviderInfo[];
};

export function PresetPreview({ form, providers }: Props) {
  const name = useWatch({ control: form.control, name: "name" });
  const provider = useWatch({ control: form.control, name: "provider" });
  const model = useWatch({ control: form.control, name: "model" });
  const agent = useWatch({ control: form.control, name: "agent" });
  const providerName = provider ? getProviderName(providers, provider) : "Choose a provider";
  const configAware = provider ? providerConsumesConfig(provider) : false;
  const iconColor = provider ? PROVIDER_ICON_COLORS[provider] : undefined;

  return (
    <aside className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Preview
        </span>
        <span className="rounded-full border border-border/70 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
          {configAware ? "config" : "defaults"}
        </span>
      </div>

      <div className="rounded-lg border border-border/70 bg-card px-3 py-2.5 shadow-[0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-muted/50 text-muted-foreground"
            style={iconColor ? { color: iconColor } : undefined}
          >
            <AgentIcon provider={provider} className="size-4" />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-[13px] font-medium",
                !name?.trim() && "text-muted-foreground",
              )}
            >
              {name?.trim() || "Untitled preset"}
            </p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">{providerName}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <PreviewRow label="Model" value={configAware ? model?.trim() : ""} />
        <PreviewRow label="Agent" value={configAware ? agent?.trim() : ""} />
      </div>

      <p className="mt-auto text-[11px] leading-relaxed text-muted-foreground">
        {configAware
          ? "Model and agent are passed to the provider when a terminal starts."
          : `${providerName} keeps its own launch defaults.`}
      </p>
    </aside>
  );
}

function PreviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card/40 px-2 py-1.5">
      <span className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </span>
      <span
        className={cn(
          "truncate font-mono text-[10px]",
          value ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {value || "Default"}
      </span>
    </div>
  );
}
