import { useCallback, useEffect, useRef } from "react";

import { errorMessage } from "@/lib/ipc";
import { workspaceService } from "@/services/workspace";
import { useWorkspacesStore } from "@/stores/workspaces";
import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

export function useWorkspaces() {
  const { state, setState } = useWorkspacesStore();
  const setStateRef = useRef(setState);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const refresh = useCallback(async () => {
    try {
      const workspaces = await workspaceService.listWorkspaces();
      setStateRef.current((prev) => ({ ...prev!, workspaces }));
    } catch (error) {
      console.error(errorMessage(error));
    }
  }, []);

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
      const workspace = await workspaceService.create({ name, projectPath, icon, color });
      await refresh();
      setStateRef.current((prev) => ({ ...prev!, activeId: workspace.id }));
      return workspace;
    },
    [refresh],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const workspace = await workspaceService.rename({ id, name });
      await refresh();
      return workspace;
    },
    [refresh],
  );

  const update = useCallback(
    async (
      id: string,
      name: string,
      icon?: WorkspaceIcon | null,
      color?: WorkspaceColor | null,
    ) => {
      const workspace = await workspaceService.update({ id, name, icon, color });
      await refresh();
      return workspace;
    },
    [refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      await workspaceService.delete(id);
      await refresh();
      setStateRef.current((prev) => ({
        ...prev!,
        activeId: prev!.activeId === id ? null : prev!.activeId,
      }));
    },
    [refresh],
  );

  const markOpened = useCallback(
    async (id: string) => {
      await workspaceService.open(id);
      await refresh();
    },
    [refresh],
  );

  const select = useCallback(
    (id: string) => {
      setStateRef.current((prev) => ({ ...prev!, activeId: id }));
      void markOpened(id);
    },
    [markOpened],
  );

  return {
    workspaces: state.workspaces,
    activeId: state.activeId,
    loading: false,
    error: null,
    refresh,
    create,
    rename,
    update,
    remove,
    markOpened,
    select,
  };
}
