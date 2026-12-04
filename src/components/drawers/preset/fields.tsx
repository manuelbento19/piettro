import { Check, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { getProviderName, providerConsumesConfig } from "@/lib/agents";
import type { AgentPresetValues } from "@/schemas/agent";
import type { ProviderInfo } from "@/types/agent";

type Props = {
  form: UseFormReturn<AgentPresetValues>;
  providers: ProviderInfo[];
  autoFocus?: boolean;
};

export function PresetFields({ form, providers, autoFocus = false }: Props) {
  const provider = useWatch({ control: form.control, name: "provider" });
  const model = useWatch({ control: form.control, name: "model" });
  const agent = useWatch({ control: form.control, name: "agent" });
  const hasConfig = Boolean(model?.trim() || agent?.trim());
  const showMismatch = hasConfig && !providerConsumesConfig(provider);

  return (
    <div className="flex flex-col gap-5">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem className="gap-1.5">
            <FormLabel className="text-[12px] font-medium">Preset name</FormLabel>
            <FormControl>
              <Input
                placeholder="Fast coder"
                className="h-10 rounded-lg bg-card/40 px-3 text-sm"
                autoFocus={autoFocus}
                {...field}
              />
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="provider"
        render={({ field }) => (
          <FormItem className="gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <FormLabel className="text-[12px] font-medium">Provider</FormLabel>
              <span className="text-[10px] text-muted-foreground">Choose a CLI</span>
            </div>
            {providers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-card/30 px-3 py-5 text-center">
                <p className="text-[12px] font-medium">No providers detected</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Refresh providers in the sidebar to create a preset.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {providers.map((choice) => {
                  const selected = field.value === choice.id;
                  const configAware = providerConsumesConfig(choice.id);

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => field.onChange(choice.id)}
                      className={cn(
                        "group/card relative flex min-h-[60px] min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all duration-150",
                        selected
                          ? "border-primary/45 bg-primary/[0.07] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_18%,transparent)]"
                          : "border-border/70 bg-card/40 hover:border-border hover:bg-accent/50",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                          selected
                            ? "border-primary/25 bg-primary/10"
                            : "border-border/60 bg-muted/40",
                          PROVIDER_ICON_COLORS[choice.id]
                            ? undefined
                            : selected
                              ? "text-primary"
                              : "text-muted-foreground",
                        )}
                        style={{ color: PROVIDER_ICON_COLORS[choice.id] ?? undefined }}
                      >
                        <AgentIcon provider={choice.id} className="size-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block truncate text-[12.5px] leading-tight",
                            selected ? "font-semibold" : "font-medium",
                          )}
                        >
                          {choice.displayName}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[10px] leading-none text-muted-foreground">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              choice.installed ? "bg-emerald-500" : "bg-muted-foreground/40",
                            )}
                          />
                          <span className="truncate">
                            {choice.installed ? "Installed" : "Not found"} ·{" "}
                            {configAware ? "config" : "defaults"}
                          </span>
                        </span>
                      </span>
                      {selected && <Check className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
        <div className="flex items-start gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card/60 text-muted-foreground">
            <SlidersHorizontal className="size-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-[12px] font-medium">Launch configuration</p>
              <span className="rounded-full border border-border/70 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                optional
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Passed to the selected provider when a terminal starts.
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="model"
            render={({ field }) => (
              <FormItem className="gap-1.5">
                <FormLabel className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Model
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder="provider/model"
                    className="h-9 rounded-lg bg-card/40 font-mono text-xs"
                    {...field}
                  />
                </FormControl>
                <FormMessage className="text-[11px]" />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="agent"
            render={({ field }) => (
              <FormItem className="gap-1.5">
                <FormLabel className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Agent
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder="optional"
                    className="h-9 rounded-lg bg-card/40 font-mono text-xs"
                    {...field}
                  />
                </FormControl>
                <FormMessage className="text-[11px]" />
              </FormItem>
            )}
          />
        </div>
      </div>

      {showMismatch && (
        <div className="flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <TriangleAlert className="size-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-amber-800 dark:text-amber-300">
              Launch config will be ignored
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-amber-700/85 dark:text-amber-300/75">
              <span className="font-medium">{getProviderName(providers, provider)}</span> keeps its
              own defaults. Model and agent only apply to OpenCode presets.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
