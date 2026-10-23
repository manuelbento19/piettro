import {
  BookOpen,
  Code,
  FlaskConical,
  Folder,
  Globe,
  Layers,
  Rocket,
  Terminal,
  type LucideIcon,
} from "lucide-react";

import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

export const DEFAULT_WORKSPACE_ICON: WorkspaceIcon = "folder";
export const DEFAULT_WORKSPACE_COLOR: WorkspaceColor = "cobalt";

export const WORKSPACE_ICON_CHOICES = [
  "folder",
  "code",
  "globe",
  "rocket",
  "flask-conical",
  "book-open",
  "terminal",
  "layers",
] as const satisfies readonly WorkspaceIcon[];

export const WORKSPACE_COLOR_CHOICES = [
  "cobalt",
  "violet",
  "emerald",
  "teal",
  "amber",
  "rose",
  "sky",
  "slate",
] as const satisfies readonly WorkspaceColor[];

export const WORKSPACE_ICON_COMPONENTS: Record<WorkspaceIcon, LucideIcon> = {
  folder: Folder,
  code: Code,
  globe: Globe,
  rocket: Rocket,
  "flask-conical": FlaskConical,
  "book-open": BookOpen,
  terminal: Terminal,
  layers: Layers,
};

export const WORKSPACE_COLOR_HEX: Record<WorkspaceColor, string> = {
  cobalt: "#5b8cff",
  violet: "#8b7cff",
  emerald: "#34d399",
  teal: "#2dd4bf",
  amber: "#fbbf24",
  rose: "#fb7185",
  sky: "#38bdf8",
  slate: "#94a3b8",
};
