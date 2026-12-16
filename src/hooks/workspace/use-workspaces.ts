import { useCallback, useEffect, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";

import { capture } from "@/lib/analytics";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import { errorMessage, reportError } from "@/lib/ipc";
import { workspaceFileName } from "@/lib/workspace";
import * as settingsService from "@/services/settings";
import * as workspaceService from "@/services/workspace";
import { useWorkspacesStore, type WorkspacesState } from "@/stores/workspaces";
import type {
  PendingWorkspaceImport,
  Workspace,
  WorkspaceColor,
  WorkspaceIcon,
} from "@/types/workspace";

let initialLoad: Promise<void> | null = null;

async function loadInitial(): Promise<void> {
  const [workspaces, saved] = await Promise.all([
    workspaceService.listWorkspaces(),
    settingsService.get<string>(settingsService.LAST_WORKSPACE_KEY).catch(() => null),
  ]);

  useWorkspacesStore.setState({
    workspaces,
    activeId: saved && workspaces.some((workspace) => workspace.id === saved) ? saved : null,
  });
}

function findActiveId(workspaces: WorkspacesState["workspaces"], activeId: string | null) {
  return activeId && workspaces.some((workspace) => workspace.id === activeId) ? activeId : null;
}

export function useWorkspaces() {
  const { state } = useWorkspacesStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    initialLoad ??= loadInitial();

    void initialLoad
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
    useWorkspacesStore.setState({
      workspaces,
      activeId: findActiveId(workspaces, useWorkspacesStore.getState().activeId),
    });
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
      useWorkspacesStore.setState({
        ...useWorkspacesStore.getState(),
        activeId: workspace.id,
      });
      void settingsService.setActiveWorkspace(workspace.id).catch(() => {});
      capture(ANALYTICS_EVENTS.workspaceCreated, {
        has_icon: Boolean(icon),
        has_color: Boolean(color),
      });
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
      await workspaceService.remove(id);
      await refresh();

      if (useWorkspacesStore.getState().activeId !== id) return;
      useWorkspacesStore.setState({ ...useWorkspacesStore.getState(), activeId: null });
      void settingsService.setActiveWorkspace(null).catch(() => {});
    },
    [refresh],
  );

  const exportOne = useCallback(async (workspace: Workspace) => {
    try {
      const path = await saveDialog({
        title: "Export workspace",
        defaultPath: workspaceFileName(workspace.name, workspace.id),
        filters: [{ name: "Piettro workspace", extensions: ["piettro"] }],
      });
      if (!path) return false;

      await workspaceService.exportWorkspace(workspace.id, path);
      toast.success("Workspace exported");
      capture(ANALYTICS_EVENTS.workspaceExported);
      return true;
    } catch (error) {
      reportError(error, "workspace-export");
      return false;
    }
  }, []);

  const pickImportFile = useCallback(async (): Promise<PendingWorkspaceImport | null> => {
    try {
      const selected = await openDialog({
        title: "Import workspace",
        multiple: false,
        filters: [{ name: "Piettro workspace", extensions: ["piettro"] }],
      });
      const path = Array.isArray(selected) ? selected[0] : selected;
      if (!path) return null;

      const preview = await workspaceService.inspectWorkspaceFile(path);
      return { path, preview };
    } catch (error) {
      reportError(error, "workspace-import");
      return null;
    }
  }, []);

  const importOne = useCallback(
    async (
      path: string,
      values: {
        name: string;
        projectPath: string;
        icon?: WorkspaceIcon | null;
        color?: WorkspaceColor | null;
      },
    ) => {
      try {
        const workspace = await workspaceService.importWorkspace({
          path,
          projectPath: values.projectPath,
          name: values.name,
          icon: values.icon,
          color: values.color,
        });
        await refresh();
        useWorkspacesStore.setState({
          ...useWorkspacesStore.getState(),
          activeId: workspace.id,
        });
        void settingsService.setActiveWorkspace(workspace.id).catch(() => {});
        capture(ANALYTICS_EVENTS.workspaceImported, {
          has_icon: Boolean(workspace.icon),
          has_color: Boolean(workspace.color),
        });
        toast.success("Workspace imported");
        return workspace;
      } catch (error) {
        reportError(error, "workspace-import");
        return null;
      }
    },
    [refresh],
  );

  const markOpened = useCallback(
    async (id: string) => {
      try {
        await workspaceService.open(id);
        await refresh();
      } catch (error) {
        reportError(error, "workspace-open");
      }
    },
    [refresh],
  );

  const select = useCallback(
    (id: string) => {
      useWorkspacesStore.setState({ ...useWorkspacesStore.getState(), activeId: id });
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
    update,
    remove,
    exportOne,
    pickImportFile,
    importOne,
    markOpened,
    select,
  };
}
