import { CircleAlert } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { getAgentIcon, getProviderName, providerConsumesConfig } from "@/lib/agents";
import type { AgentPresetValues } from "@/schemas/agent";
import type { ProviderInfo } from "@/types/agent";

type Props = {
  form: UseFormReturn<AgentPresetValues>;
  providers: ProviderInfo[];
};

export function PresetFields({ form, providers }: Props) {
  const provider = useWatch({ control: form.control, name: "provider" });
  const model = useWatch({ control: form.control, name: "model" });
  const agent = useWatch({ control: form.control, name: "agent" });
  const hasConfig = Boolean(model?.trim() || agent?.trim());
  const showMismatch = hasConfig && !providerConsumesConfig(provider);

  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Preset name</FormLabel>
            <FormControl>
              <Input placeholder="Fast coder" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="provider"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Provider</FormLabel>
            <div className="grid grid-cols-2 gap-2">
              {providers.map((choice) => {
                const Icon = getAgentIcon(choice.id);
                const selected = field.value === choice.id;
                const dropsConfig = hasConfig && !providerConsumesConfig(choice.id);

                return (
                  <button
                    key={choice.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => field.onChange(choice.id)}
                    className={cn(
                      "flex h-10 min-w-0 items-center gap-2 rounded-lg border px-2.5 transition-colors",
                      selected ? "border-primary bg-accent" : "hover:bg-accent/50",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        selected ? "text-primary" : "text-muted-foreground",
                      )}
                    />
                    <span
                      className={cn(
                        "min-w-0 truncate text-[13px]",
                        selected ? "font-semibold" : "font-medium",
                      )}
                    >
                      {choice.displayName}
                    </span>
                    {dropsConfig && <CircleAlert className="size-3.5 shrink-0 text-amber-500" />}
                  </button>
                );
              })}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="flex gap-3">
        <FormField
          control={form.control}
          name="model"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormLabel>Model</FormLabel>
              <FormControl>
                <Input placeholder="provider/model" className="font-mono text-xs" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="agent"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormLabel>Agent</FormLabel>
              <FormControl>
                <Input placeholder="optional" className="font-mono text-xs" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {showMismatch && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-medium">Only applies to OpenCode.</span>{" "}
            {getProviderName(providers, provider)} ignores model and agent — the preset will not
            change this terminal.
          </p>
        </div>
      )}
    </>
  );
}
