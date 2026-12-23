import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Workspace, WorkspaceFilePreview } from "@/types/workspace";

const {
  listMock,
  createMock,
  exportMock,
  inspectMock,
  importMock,
  getMock,
  setActiveMock,
  openDialogMock,
  saveDialogMock,
  toastSuccessMock,
  toastErrorMock,
  captureMock,
} = vi.hoisted(() => ({
  listMock: vi.fn(),
  createMock: vi.fn(),
  exportMock: vi.fn(),
  inspectMock: vi.fn(),
  importMock: vi.fn(),
  getMock: vi.fn(),
  setActiveMock: vi.fn(),
  openDialogMock: vi.fn(),
  saveDialogMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  captureMock: vi.fn(),
}));

vi.mock("@/services/workspace", () => ({
  listWorkspaces: listMock,
  create: createMock,
  exportWorkspace: exportMock,
  inspectWorkspaceFile: inspectMock,
  importWorkspace: importMock,
}));

vi.mock("@/services/settings", () => ({
  LAST_WORKSPACE_KEY: "lastOpenedWorkspaceId",
  get: getMock,
  setActiveWorkspace: setActiveMock,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: openDialogMock,
  save: saveDialogMock,
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccessMock, error: toastErrorMock },
}));

vi.mock("@/lib/analytics", () => ({ capture: captureMock }));

function workspace(id: string, name: string): Workspace {
  return {
    id,
    name,
    projectPath: `/tmp/${id}`,
    viewportX: 0,
    viewportY: 0,
    viewportZoom: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    lastOpenedAt: null,
    icon: "code",
    color: "cobalt",
  };
}

function preview(): WorkspaceFilePreview {
  return {
    name: "Simple App",
    icon: "code",
    color: "cobalt",
    projectPath: "/Users/old/simple-app",
    exportedAt: "2026-01-01T00:00:00Z",
    appVersion: "1.2.2",
    counts: {
      nodes: 3,
      notes: 1,
      agents: 1,
      terminals: 1,
      browsers: 0,
      edges: 1,
      presets: 1,
      prompts: 1,
    },
  };
}

async function renderWorkspaces() {
  const { useWorkspaces } = await import("@/hooks/workspace/use-workspaces");
  const rendered = renderHook(() => useWorkspaces());
  await waitFor(() => expect(rendered.result.current.loading).toBe(false));
  return rendered;
}

beforeEach(() => {
  vi.resetModules();
  for (const mock of [
    listMock,
    createMock,
    exportMock,
    inspectMock,
    importMock,
    getMock,
    setActiveMock,
    openDialogMock,
    saveDialogMock,
    toastSuccessMock,
    toastErrorMock,
    captureMock,
  ]) {
    mock.mockReset();
  }
  listMock.mockResolvedValue([]);
  getMock.mockResolvedValue(null);
  setActiveMock.mockResolvedValue(undefined);
});

describe("workspace transfer", () => {
  it("exports a workspace to the selected path with a slugged default filename", async () => {
    const source = workspace("3f2a9c1e-1111-2222-3333-444444444444", "Simple App");
    listMock.mockResolvedValue([source]);
    saveDialogMock.mockResolvedValue("/tmp/simple-app-3f2a9c1e.piettro");
    exportMock.mockResolvedValue("/tmp/simple-app-3f2a9c1e.piettro");

    const { result } = await renderWorkspaces();
    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.exportOne(source);
    });

    expect(ok).toBe(true);
    expect(saveDialogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: "simple-app-3f2a9c1e.piettro",
        filters: [expect.objectContaining({ extensions: ["piettro"] })],
      }),
    );
    expect(exportMock).toHaveBeenCalledWith(source.id, "/tmp/simple-app-3f2a9c1e.piettro");
    expect(toastSuccessMock).toHaveBeenCalledWith("Workspace exported");
    expect(captureMock).toHaveBeenCalledWith("workspace_exported");
  });

  it("does nothing when the export save dialog is cancelled", async () => {
    const { result } = await renderWorkspaces();
    saveDialogMock.mockResolvedValue(null);

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.exportOne(workspace("ws-1", "Simple App"));
    });

    expect(ok).toBe(false);
    expect(exportMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it("reports export failures without a success toast", async () => {
    const { result } = await renderWorkspaces();
    saveDialogMock.mockResolvedValue("/tmp/simple-app.piettro");
    exportMock.mockRejectedValue(new Error("disk full"));

    await act(async () => {
      await result.current.exportOne(workspace("ws-1", "Simple App"));
    });

    expect(toastErrorMock).toHaveBeenCalledWith("disk full", { id: "workspace-export" });
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it("picks and inspects a .piettro file", async () => {
    const { result } = await renderWorkspaces();
    openDialogMock.mockResolvedValue("/tmp/simple-app.piettro");
    inspectMock.mockResolvedValue(preview());

    let picked: Awaited<ReturnType<typeof result.current.pickImportFile>> = null;
    await act(async () => {
      picked = await result.current.pickImportFile();
    });

    expect(openDialogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        multiple: false,
        filters: [expect.objectContaining({ extensions: ["piettro"] })],
      }),
    );
    expect(inspectMock).toHaveBeenCalledWith("/tmp/simple-app.piettro");
    expect(picked).toEqual({ path: "/tmp/simple-app.piettro", preview: preview() });
  });

  it("returns null when the import file dialog is cancelled", async () => {
    const { result } = await renderWorkspaces();
    openDialogMock.mockResolvedValue(null);

    let picked: Awaited<ReturnType<typeof result.current.pickImportFile>> = null;
    await act(async () => {
      picked = await result.current.pickImportFile();
    });

    expect(picked).toBeNull();
    expect(inspectMock).not.toHaveBeenCalled();
  });

  it("imports a workspace, activates it, and persists the selection", async () => {
    const imported = workspace("ws-imported", "Imported App");
    importMock.mockResolvedValue(imported);
    listMock.mockResolvedValue([imported]);

    const { result } = await renderWorkspaces();
    let created: Workspace | null = null;
    await act(async () => {
      created = await result.current.importOne("/tmp/simple-app.piettro", {
        name: "Imported App",
        projectPath: "/tmp/local-project",
        icon: "rocket",
        color: "emerald",
      });
    });

    expect(created).toEqual(imported);
    expect(importMock).toHaveBeenCalledWith({
      path: "/tmp/simple-app.piettro",
      projectPath: "/tmp/local-project",
      name: "Imported App",
      icon: "rocket",
      color: "emerald",
    });
    expect(result.current.activeId).toBe("ws-imported");
    expect(setActiveMock).toHaveBeenCalledWith("ws-imported");
    expect(toastSuccessMock).toHaveBeenCalledWith("Workspace imported");
    expect(captureMock).toHaveBeenCalledWith("workspace_imported", {
      has_icon: true,
      has_color: true,
    });
  });

  it("keeps the current selection when import fails", async () => {
    importMock.mockRejectedValue(new Error("project directory does not exist"));
    listMock.mockResolvedValue([workspace("ws-1", "Simple App")]);

    const { result } = await renderWorkspaces();
    let created: Workspace | null = null;
    await act(async () => {
      created = await result.current.importOne("/tmp/simple-app.piettro", {
        name: "Imported App",
        projectPath: "/missing",
      });
    });

    expect(created).toBeNull();
    expect(result.current.activeId).toBeNull();
    expect(setActiveMock).not.toHaveBeenCalled();
    expect(toastErrorMock).toHaveBeenCalledWith("project directory does not exist", {
      id: "workspace-import",
    });
  });
});
