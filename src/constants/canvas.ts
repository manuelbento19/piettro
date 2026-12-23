import { Monitor, Moon, Sun } from "lucide-react";

import { CanvasNodeKind, TerminalTheme } from "@/types/canvas";

export const DEFAULT_SIZES: Record<CanvasNodeKind, { width: number; height: number }> = {
  note: { width: 260, height: 220 },
  terminal: { width: 520, height: 340 },
  agent: { width: 520, height: 340 },
  browser: { width: 640, height: 420 },
};

export const NOTE_COLORS = ["slate", "amber", "emerald", "sky", "rose"] as const;

export const TERMINAL_FONTS = [
  "System default mono",
  "JetBrains Mono",
  "Geist Mono",
  "IBM Plex Mono",
  "Fira Code",
] as const;

export const TERMINAL_THEME_IDS = [
  "system",
  "dark",
  "light",
] as const satisfies readonly TerminalTheme[];

export const TERMINAL_THEMES: Array<{
  id: TerminalTheme;
  label: string;
  icon: typeof Monitor;
}> = [
  { id: "system", label: "System", icon: Monitor },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "light", label: "Light", icon: Sun },
];

export const NOTE_COLOR_CLASSES: Record<(typeof NOTE_COLORS)[number], string> = {
  slate: "bg-muted-foreground",
  amber: "bg-amber-400",
  emerald: "bg-emerald-400",
  sky: "bg-sky-400",
  rose: "bg-rose-400",
};

export const NOTE_COLOR_HEX: Record<(typeof NOTE_COLORS)[number], string> = {
  slate: "var(--muted-foreground)",
  amber: "#fbbf24",
  emerald: "#34d399",
  sky: "#38bdf8",
  rose: "#fb7185",
};
