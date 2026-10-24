import { CanvasNodeKind } from "@/types/canvas";

export const DEFAULT_SIZES: Record<CanvasNodeKind, { width: number; height: number }> = {
  note: { width: 260, height: 220 },
  terminal: { width: 520, height: 340 },
  agent: { width: 520, height: 340 },
};

export const NOTE_COLORS = ["slate", "amber", "emerald", "sky", "rose"] as const;
