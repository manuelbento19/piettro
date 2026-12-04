import { Check } from "lucide-react";
import { cn } from "cn";

import {
  WORKSPACE_COLOR_CHOICES,
  WORKSPACE_COLOR_HEX,
  WORKSPACE_ICON_CHOICES,
  WORKSPACE_ICON_COMPONENTS,
} from "@/constants/workspace";
import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

type IconPickerProps = {
  value: WorkspaceIcon;
  onChange: (value: WorkspaceIcon) => void;
};

export function WorkspaceIconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div className="grid grid-cols-8 gap-1.5">
      {WORKSPACE_ICON_CHOICES.map((choice) => {
        const Icon = WORKSPACE_ICON_COMPONENTS[choice];
        const selected = choice === value;
        return (
          <button
            key={choice}
            type="button"
            aria-label={`Icon ${choice}`}
            aria-pressed={selected}
            title={choice}
            onClick={() => onChange(choice)}
            className={cn(
              "flex size-9 items-center justify-center rounded-[10px] border transition-colors",
              selected
                ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/30"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {/* Static lucide lookup from the workspace theme, not a component factory. */}
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

type ColorPickerProps = {
  value: WorkspaceColor;
  onChange: (value: WorkspaceColor) => void;
};

function isLightColor(hex: string) {
  const value = hex.replace("#", "");
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

export function WorkspaceColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {WORKSPACE_COLOR_CHOICES.map((choice) => {
        const selected = choice === value;
        const hex = WORKSPACE_COLOR_HEX[choice];
        return (
          <button
            key={choice}
            type="button"
            aria-label={`Color ${choice}`}
            aria-pressed={selected}
            title={choice}
            onClick={() => onChange(choice)}
            className={cn(
              "flex size-7 items-center justify-center rounded-full shadow-sm transition-all",
              selected
                ? "ring-2 ring-foreground ring-offset-2 ring-offset-popover"
                : "hover:scale-105",
            )}
            style={{ backgroundColor: hex }}
          >
            {selected ? (
              <Check
                className={cn("size-3.5", isLightColor(hex) ? "text-neutral-950" : "text-white")}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
