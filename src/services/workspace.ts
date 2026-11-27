import { invoke } from "@tauri-apps/api/core";
import type { Workspace, WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

type CreateWorkspaceDTO = {
  name: string;
  projectPath: string;
  icon?: WorkspaceIcon | null;
  color?: WorkspaceColor | null;
};

type RenameWorkspaceDTO = {
  id: string;
  name: string;
};

type UpdateWorkspaceDTO = {
  id: string;
  name: string;
  icon?: WorkspaceIcon | null;
  color?: WorkspaceColor | null;
};

type SetViewportDTO = {
  id: string;
  x: number;
  y: number;
  zoom: number;
};

export function listWorkspaces(): Promise<Workspace[]> {
  return invoke<Workspace[]>("workspace_list");
}

export function create({
  name,
  projectPath,
  icon = null,
  color = null,
}: CreateWorkspaceDTO): Promise<Workspace> {
  return invoke<Workspace>("workspace_create", {
    name,
    projectPath,
    icon,
    color,
  });
}

export function rename({ id, name }: RenameWorkspaceDTO): Promise<Workspace> {
  return invoke<Workspace>("workspace_rename", { id, name });
}

export function update({
  id,
  name,
  icon = null,
  color = null,
}: UpdateWorkspaceDTO): Promise<Workspace> {
  return invoke<Workspace>("workspace_update", { id, name, icon, color });
}

export function open(id: string): Promise<Workspace> {
  return invoke<Workspace>("workspace_open", { id });
}

export function setViewport({ id, x, y, zoom }: SetViewportDTO): Promise<void> {
  return invoke("workspace_set_viewport", {
    id,
    viewportX: x,
    viewportY: y,
    viewportZoom: zoom,
  });
}

export function remove(id: string): Promise<void> {
  return invoke("workspace_delete", { id });
}
