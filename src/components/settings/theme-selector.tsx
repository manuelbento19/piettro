import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { cn } from "cn";

import { useThemeStore, type Theme } from "@/stores/theme";

const THEME_OPTIONS: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function ThemeSelector() {
  const {
    state: { theme },
    setState: setTheme,
  } = useThemeStore();

  return (
    <div role="group" aria-label="Theme" className="grid grid-cols-3 gap-2">
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = theme === value;

        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => setTheme((prev) => ({ ...prev, theme: value }))}
            className={cn(
              "flex flex-col items-center gap-2 rounded-xl border px-3 py-3.5 text-xs font-medium transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              selected
                ? "border-primary/60 bg-primary/10 text-foreground"
                : "border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4", selected && "text-primary")} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
