import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_HEX,
  WORKSPACE_ICON_COMPONENTS,
} from "@/constants/workspace";
import { Workspace } from "@/types/workspace";
import { LucideIcon } from "lucide-react";

export function getWorkspaceIcon(workspace: Pick<Workspace, "icon">): LucideIcon {
  return WORKSPACE_ICON_COMPONENTS[workspace.icon ?? DEFAULT_WORKSPACE_ICON];
}

export function getWorkspaceColorHex(workspace: Pick<Workspace, "color">): string {
  return WORKSPACE_COLOR_HEX[workspace.color ?? DEFAULT_WORKSPACE_COLOR];
}

export function workspaceSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "workspace";
}

export function workspaceFileName(name: string, id: string): string {
  const slug = workspaceSlug(name);
  const shortId = id.slice(0, 8);
  return shortId ? `${slug}-${shortId}.piettro` : `${slug}.piettro`;
}
