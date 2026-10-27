import type { Workspace, WorkspaceColor, WorkspaceIcon } from "@/types/workspace";
import type { WorkspacesSetState } from "@/stores/workspaces";

//Workspace domain actions.

export function createWorkspace(
  setState: WorkspacesSetState,
  input: {
    name: string;
    projectPath: string;
    icon: WorkspaceIcon | null;
    color: WorkspaceColor | null;
  },
): Workspace {
  const now = new Date().toISOString();
  const workspace: Workspace = {
    id: crypto.randomUUID(),
    name: input.name,
    projectPath: input.projectPath,
    icon: input.icon,
    color: input.color,
    viewportX: 0,
    viewportY: 0,
    viewportZoom: 1,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
  };
  setState((prev) => ({ ...prev!, workspaces: [...prev!.workspaces, workspace] }));
  return workspace;
}

export function updateWorkspace(
  setState: WorkspacesSetState,
  id: string,
  input: {
    name: string;
    icon: WorkspaceIcon | null;
    color: WorkspaceColor | null;
  },
): void {
  const now = new Date().toISOString();
  setState((prev) => ({
    ...prev!,
    workspaces: prev!.workspaces.map((workspace) =>
      workspace.id === id ? { ...workspace, ...input, updatedAt: now } : workspace,
    ),
  }));
}

export function removeWorkspace(setState: WorkspacesSetState, id: string): void {
  setState((prev) => ({
    ...prev!,
    workspaces: prev!.workspaces.filter((workspace) => workspace.id !== id),
    activeId: prev!.activeId === id ? null : prev!.activeId,
  }));
}

export function selectWorkspace(setState: WorkspacesSetState, id: string): void {
  setState((prev) => ({ ...prev!, activeId: id }));
}
