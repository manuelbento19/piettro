import { useCallback, useEffect } from "react";

import {
  createWorkspace as createWorkspaceIpc,
  deleteWorkspace as deleteWorkspaceIpc,
  errorMessage,
  listWorkspaces,
  openWorkspace,
  renameWorkspace as renameWorkspaceIpc,
} from "@/lib/ipc";
import { useWorkspacesStore } from "@/stores/workspaces";
import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

export function useWorkspaces() {
  const { state, setState } = useWorkspacesStore();

  const refresh = useCallback(async () => {
    try {
      const workspaces = await listWorkspaces();
      setState((prev) => ({ ...prev!, workspaces }));
    } catch (error) {
      console.error(errorMessage(error));
    }
  }, [setState]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const create = useCallback(
    async (
      name: string,
      projectPath: string,
      icon?: WorkspaceIcon | null,
      color?: WorkspaceColor | null,
    ) => {
      const workspace = await createWorkspaceIpc(name, projectPath, icon, color);
      await refresh();
      setState((prev) => ({ ...prev!, activeId: workspace.id }));
      return workspace;
    },
    [refresh, setState],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const workspace = await renameWorkspaceIpc(id, name);
      await refresh();
      return workspace;
    },
    [refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteWorkspaceIpc(id);
      await refresh();
      setState((prev) => ({
        ...prev!,
        activeId: prev!.activeId === id ? null : prev!.activeId,
      }));
    },
    [refresh, setState],
  );

  const markOpened = useCallback(
    async (id: string) => {
      await openWorkspace(id);
      await refresh();
    },
    [refresh],
  );

  const select = useCallback(
    (id: string) => {
      setState((prev) => ({ ...prev!, activeId: id }));
      void markOpened(id);
    },
    [setState, markOpened],
  );

  return {
    workspaces: state.workspaces,
    activeId: state.activeId,
    loading: false,
    error: null,
    refresh,
    create,
    rename,
    remove,
    markOpened,
    select,
  };
}
