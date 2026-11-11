import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/ipc";
import { LAST_WORKSPACE_KEY, settingsService } from "@/services/settings";
import { workspaceService } from "@/services/workspace";
import { useWorkspacesStore, type WorkspacesState } from "@/stores/workspaces";
import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

async function loadInitial(): Promise<WorkspacesState> {
  const [workspaces, saved] = await Promise.all([
    workspaceService.listWorkspaces(),
    settingsService.get<string>(LAST_WORKSPACE_KEY).catch(() => null),
  ]);

  const activeId = saved && workspaces.some((workspace) => workspace.id === saved) ? saved : null;
  return { workspaces, activeId };
}

let initialLoad: Promise<WorkspacesState> | null = null;

function findActiveId(workspaces: WorkspacesState["workspaces"], activeId: string | null) {
  return activeId && workspaces.some((workspace) => workspace.id === activeId) ? activeId : null;
}

export function useWorkspaces() {
  const { state, setState } = useWorkspacesStore();
  const setStateRef = useRef(setState);
  const activeIdRef = useRef(state.activeId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setStateRef.current = setState;
    activeIdRef.current = state.activeId;
  }, [setState, state.activeId]);

  useEffect(() => {
    let cancelled = false;
    initialLoad ??= loadInitial();

    void initialLoad
      .then((next) => {
        if (!cancelled) setStateRef.current(next);
      })
      .catch((error) => {
        initialLoad = null;
        if (!cancelled) setError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const retry = useCallback(() => {
    initialLoad = null;
    setLoading(true);
    setError(null);
    setReloadToken((token) => token + 1);
  }, []);

  const refresh = useCallback(async () => {
    const workspaces = await workspaceService.listWorkspaces();
    setStateRef.current((prev) => ({
      workspaces,
      activeId: findActiveId(workspaces, prev?.activeId ?? null),
    }));
    return workspaces;
  }, []);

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
      void settingsService.setActiveWorkspace(workspace.id).catch(() => {});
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

      if (activeIdRef.current !== id) return;
      setStateRef.current((prev) => ({ ...prev!, activeId: null }));
      void settingsService.setActiveWorkspace(null).catch(() => {});
    },
    [refresh],
  );

  const markOpened = useCallback(
    async (id: string) => {
      try {
        await workspaceService.open(id);
        await refresh();
      } catch (error) {
        console.error(errorMessage(error));
      }
    },
    [refresh],
  );

  const select = useCallback(
    (id: string) => {
      setStateRef.current((prev) => ({ ...prev!, activeId: id }));
      void markOpened(id);
      void settingsService.setActiveWorkspace(id).catch(() => {});
    },
    [markOpened],
  );

  return {
    workspaces: state.workspaces,
    activeId: state.activeId,
    loading,
    error,
    retry,
    refresh,
    create,
    rename,
    update,
    remove,
    markOpened,
    select,
  };
}
