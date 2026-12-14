import { Check } from "lucide-react";
import { cn } from "cn";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NOTE_COLORS, NOTE_COLOR_CLASSES } from "@/constants/canvas";
import { noteColorHex, resolveNoteColor } from "@/lib/notes";

type NoteColor = (typeof NOTE_COLORS)[number];

type Props = {
  value: string | undefined;
  onChange: (color: NoteColor) => void;
};

export function NoteColorMenu({ value, onChange }: Props) {
  const color = resolveNoteColor(value);
  const hex = noteColorHex(value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="Note color"
          aria-label="Note color"
          className="nodrag flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span
            className="size-3 rounded-full border border-black/10 dark:border-white/10"
            style={{ backgroundColor: hex }}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="min-w-36">
        {NOTE_COLORS.map((key) => (
          <DropdownMenuItem key={key} onSelect={() => onChange(key)} className="capitalize">
            <span
              className={cn(
                "size-3 rounded-full border border-black/10 dark:border-white/10",
                NOTE_COLOR_CLASSES[key],
              )}
            />
            {key}
            {color === key && <Check className="ml-auto size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NoteColorSwatches({ value, onChange }: Props) {
  const color = resolveNoteColor(value);

  return (
    <div className="flex items-center gap-0.5">
      {NOTE_COLORS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={`Set color ${key}`}
          title={key}
          onClick={() => onChange(key)}
          className="flex size-6 items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              "size-4 rounded-full border border-black/10 dark:border-white/10",
              NOTE_COLOR_CLASSES[key],
              color === key && "ring-2 ring-foreground/40 ring-offset-2 ring-offset-canvas",
            )}
          />
        </button>
      ))}
    </div>
  );
}
