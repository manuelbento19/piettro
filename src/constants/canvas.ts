import { CanvasNodeKind } from "@/types/canvas";

export const DEFAULT_SIZES: Record<CanvasNodeKind, { width: number; height: number }> = {
  note: { width: 260, height: 220 },
  terminal: { width: 520, height: 340 },
  agent: { width: 520, height: 340 },
};

export const NOTE_COLORS = ["slate", "amber", "emerald", "sky", "rose"] as const;

export const NOTE_COLOR_CLASSES: Record<(typeof NOTE_COLORS)[number], string> = {
  slate: "bg-muted-foreground",
  amber: "bg-amber-400",
  emerald: "bg-emerald-400",
  sky: "bg-sky-400",
  rose: "bg-rose-400",
};
