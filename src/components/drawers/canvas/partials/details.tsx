import { CircleAlert, SquareTerminal } from "lucide-react";
import type { Control } from "react-hook-form";
import { useWatch } from "react-hook-form";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { providerCommand } from "@/lib/agents";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { ProviderInfo } from "@/types/agent";

export function DetailsTab({
  control,
  providers,
  onChooseProvider,
}: {
  control: Control<ConfigureNodeValues>;
  providers: ProviderInfo[];
  onChooseProvider: (id: string | null) => void;
}) {
  const provider = useWatch({ control, name: "provider" }) ?? null;
  const isAgent = provider !== null;
  const selectedProvider = providers.find((candidate) => candidate.id === provider) ?? null;

  return (
    <>
      <FormField
        control={control}
        name="provider"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Agent</FormLabel>
            <FormControl>
              <div className="grid grid-cols-2 gap-2">
                {!isAgent && (
                  <ProviderChoice
                    id={null}
                    label="Shell (no agent)"
                    command="zsh"
                    selected={field.value === null}
                    onSelect={() => onChooseProvider(null)}
                  />
                )}
                {providers.map((choice) => (
                  <ProviderChoice
                    key={choice.id}
                    id={choice.id}
                    label={choice.displayName}
                    command={choice.command}
                    selected={field.value === choice.id}
                    onSelect={() => onChooseProvider(choice.id)}
                  />
                ))}
              </div>
            </FormControl>
            {selectedProvider && !selectedProvider.installed && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <p>
                  <span className="font-medium">
                    {selectedProvider.displayName} is not installed.
                  </span>{" "}
                  {selectedProvider.installHint}
                </p>
              </div>
            )}
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="command"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">
              Command (optional)
            </FormLabel>
            <div className="relative">
              <SquareTerminal
                className={cn(
                  "pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2",
                  isAgent ? "text-primary" : "text-muted-foreground",
                )}
              />
              <FormControl>
                <Input
                  {...field}
                  placeholder={providerCommand(providers, provider)}
                  className="pl-[34px] font-mono text-[13px]"
                />
              </FormControl>
            </div>
            <FormDescription className="text-[11px]">
              Pre-filled from the agent · edit to launch a different command
            </FormDescription>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="title"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">
              Name (optional)
            </FormLabel>
            <FormControl>
              <Input {...field} placeholder={isAgent ? "Agent" : "Terminal"} />
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />
    </>
  );
}

function ProviderChoice({
  id,
  label,
  command,
  selected,
  onSelect,
}: {
  id: string | null;
  label: string;
  command: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex h-11 min-w-0 items-center gap-2 rounded-lg border px-2.5 text-left transition-colors",
        selected
          ? "border-transparent bg-primary/10"
          : "border-transparent bg-input/30 hover:bg-accent/50",
      )}
    >
      <AgentIcon
        provider={id}
        className={cn("size-4 shrink-0", selected ? "text-primary" : "text-muted-foreground")}
      />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13px] font-medium",
          selected && "text-primary",
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "shrink-0 font-mono text-[11px]",
          selected ? "text-primary" : "text-muted-foreground",
        )}
      >
        {command}
      </span>
    </button>
  );
}
