import { ChevronDown, Monitor, Moon, Palette, Sun } from "lucide-react";
import type { Control } from "react-hook-form";
import { useWatch } from "react-hook-form";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { TERMINAL_FONTS, TERMINAL_THEMES } from "@/constants/canvas";
import {
  WORKSPACE_COLOR_CHOICES,
  WORKSPACE_COLOR_HEX,
  WORKSPACE_ICON_CHOICES,
  WORKSPACE_ICON_COMPONENTS,
} from "@/constants/workspace";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { TerminalTheme } from "@/types/canvas";
import type { WorkspaceIcon } from "@/types/workspace";
import type { ProviderInfo } from "@/types/agent";

export function AppearanceTab({
  control,
  providers,
}: {
  control: Control<ConfigureNodeValues>;
  providers: ProviderInfo[];
}) {
  const provider = useWatch({ control, name: "provider" }) ?? null;
  const isAgent = provider !== null;
  const selectedProvider = providers.find((candidate) => candidate.id === provider) ?? null;

  return (
    <>
      <FormField
        control={control}
        name="icon"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Icon</FormLabel>
            {isAgent ? (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                <AgentIcon provider={provider} className="size-4" />
                Follows the selected agent
                {selectedProvider ? ` · ${selectedProvider.displayName}` : null}
              </div>
            ) : (
              <FormControl>
                <div className="flex flex-wrap gap-2">
                  {WORKSPACE_ICON_CHOICES.map((choice) => (
                    <IconTile
                      key={choice}
                      icon={choice}
                      selected={field.value === choice}
                      onSelect={() => field.onChange(choice)}
                    />
                  ))}
                </div>
              </FormControl>
            )}
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="accent"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Color</FormLabel>
            <FormControl>
              <div className="flex flex-wrap gap-2.5">
                {WORKSPACE_COLOR_CHOICES.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    title={choice}
                    aria-label={choice}
                    aria-pressed={field.value === choice}
                    onClick={() => field.onChange(choice)}
                    className={cn(
                      "size-7 rounded-full ring-offset-2 ring-offset-popover transition-shadow",
                      field.value === choice
                        ? "ring-2 ring-primary"
                        : "hover:ring-2 hover:ring-border",
                    )}
                    style={{ backgroundColor: WORKSPACE_COLOR_HEX[choice] }}
                  />
                ))}
              </div>
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="theme"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Theme</FormLabel>
            <FormControl>
              <div className="grid grid-cols-4 gap-2">
                {TERMINAL_THEMES.map((choice) => (
                  <ThemeTile
                    key={choice.id}
                    id={choice.id}
                    label={choice.label}
                    icon={choice.icon}
                    selected={field.value === choice.id}
                    onSelect={() => field.onChange(choice.id)}
                  />
                ))}
              </div>
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="font"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className="text-xs font-medium text-muted-foreground">Font</FormLabel>
            <div className="relative">
              <FormControl>
                <select
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value)}
                  className="h-10 w-full appearance-none rounded-lg border border-input bg-transparent px-2.5 pr-8 text-[13px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                >
                  {TERMINAL_FONTS.map((choice) => (
                    <option key={choice} value={choice}>
                      {choice}
                    </option>
                  ))}
                </select>
              </FormControl>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />
    </>
  );
}

function IconTile({
  icon,
  selected,
  onSelect,
}: {
  icon: WorkspaceIcon;
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = WORKSPACE_ICON_COMPONENTS[icon];

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex size-10 items-center justify-center rounded-[9px] border border-transparent transition-colors",
        selected
          ? "bg-primary/10 text-primary"
          : "bg-input/30 text-muted-foreground hover:bg-accent/50",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}

function ThemeTile({
  id,
  label,
  icon: Icon,
  selected,
  onSelect,
}: {
  id: TerminalTheme;
  label: string;
  icon: typeof Monitor | typeof Moon | typeof Sun | typeof Palette;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-theme={id}
      className={cn(
        "flex h-11 items-center justify-center gap-1.5 rounded-lg border border-transparent text-[13px] transition-colors",
        selected
          ? "bg-primary/10 text-primary"
          : "bg-input/30 text-muted-foreground hover:bg-accent/50",
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}
