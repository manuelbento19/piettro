import { Check, CircleAlert } from "lucide-react";
import type { Control } from "react-hook-form";
import { useWatch } from "react-hook-form";

import { AgentIcon } from "@/components/agents/agent-icon";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { getProviderName, providerConsumesConfig } from "@/lib/agents";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import { cn } from "cn";

export function PresetTab({
  control,
  providers,
  presets,
}: {
  control: Control<ConfigureNodeValues>;
  providers: ProviderInfo[];
  presets: AgentPreset[];
}) {
  const provider = useWatch({ control, name: "provider" }) ?? null;
  const presetId = useWatch({ control, name: "presetId" }) ?? "";
  const isAgent = provider !== null;
  const selectedPreset = presets.find((preset) => preset.id === presetId) ?? null;
  const presetMismatch =
    selectedPreset !== null && provider !== null && !providerConsumesConfig(provider);

  if (!isAgent) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        Presets apply to agent sessions. Pick an agent on the Details tab to reuse its launch
        settings.
      </div>
    );
  }

  return (
    <>
      <FormField
        control={control}
        name="presetId"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Preset</FormLabel>
            <FormControl>
              <div className="flex flex-col gap-2">
                <PresetChoice
                  label="None"
                  description="The terminal starts with the provider's defaults."
                  selected={field.value === ""}
                  onSelect={() => field.onChange("")}
                />
                {presets.map((preset) => (
                  <PresetChoice
                    key={preset.id}
                    label={preset.name}
                    description={[
                      getProviderName(providers, preset.provider),
                      preset.config.model,
                      preset.config.agent ? `agent ${preset.config.agent}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    provider={preset.provider}
                    selected={preset.id === field.value}
                    onSelect={() => field.onChange(preset.id)}
                  />
                ))}
              </div>
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      {presetMismatch && selectedPreset && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">
              Preset targets {getProviderName(providers, selectedPreset.provider)}
            </p>
            <p className="mt-0.5 text-amber-700/80 dark:text-amber-400/80">
              This terminal uses {getProviderName(providers, provider ?? "")}. The preset&apos;s
              model and agent will be ignored.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

function PresetChoice({
  label,
  description,
  provider,
  selected,
  onSelect,
}: {
  label: string;
  description: string;
  provider?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex h-12 min-w-0 items-center gap-2 rounded-lg border border-transparent px-3 text-left transition-colors",
        selected ? "bg-primary/10" : "bg-input/30 hover:bg-accent/50",
      )}
    >
      {provider ? (
        <AgentIcon
          provider={provider}
          className={cn("size-4 shrink-0", selected ? "text-primary" : "text-muted-foreground")}
        />
      ) : (
        <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[13px] font-medium", selected && "text-primary")}>
          {label}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">{description}</span>
      </span>
      {selected && <Check className="size-4 shrink-0 text-primary" />}
    </button>
  );
}
