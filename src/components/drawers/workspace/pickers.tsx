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
    <div className="flex flex-wrap gap-2">
      {WORKSPACE_ICON_CHOICES.map((choice) => {
        const Icon = WORKSPACE_ICON_COMPONENTS[choice];
        const selected = choice === value;
        return (
          <button
            key={choice}
            type="button"
            aria-label={`Icon ${choice}`}
            aria-pressed={selected}
            onClick={() => onChange(choice)}
            className={cn(
              "flex size-10 items-center justify-center rounded-[9px] border transition-colors",
              selected
                ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/40"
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

export function WorkspaceColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="flex items-center gap-2.5">
      {WORKSPACE_COLOR_CHOICES.map((choice) => {
        const selected = choice === value;
        return (
          <button
            key={choice}
            type="button"
            aria-label={`Color ${choice}`}
            aria-pressed={selected}
            onClick={() => onChange(choice)}
            className={cn(
              "size-7 rounded-full transition-opacity",
              selected
                ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                : "hover:opacity-80",
            )}
            style={{ backgroundColor: WORKSPACE_COLOR_HEX[choice] }}
          />
        );
      })}
    </div>
  );
}
