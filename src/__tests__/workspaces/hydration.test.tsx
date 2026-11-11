import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Workspace } from "@/types/workspace";

const { listMock, getMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  getMock: vi.fn(),
}));

vi.mock("@/services/workspace", () => ({
  workspaceService: { listWorkspaces: listMock },
}));

vi.mock("@/services/settings", () => ({
  LAST_WORKSPACE_KEY: "lastOpenedWorkspaceId",
  settingsService: { get: getMock, setActiveWorkspace: vi.fn() },
}));

function workspace(id: string): Workspace {
  return {
    id,
    name: id,
    projectPath: `/tmp/${id}`,
    viewportX: 0,
    viewportY: 0,
    viewportZoom: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    lastOpenedAt: null,
    icon: null,
    color: null,
  };
}

async function renderWorkspaces() {
  const { useWorkspaces } = await import("@/hooks/use-workspaces");
  return renderHook(() => useWorkspaces());
}

beforeEach(() => {
  vi.resetModules();
  listMock.mockReset();
  getMock.mockReset();
});

describe("workspace hydration", () => {
  it("restores a saved workspace that still exists", async () => {
    listMock.mockResolvedValue([workspace("ws-1"), workspace("ws-2")]);
    getMock.mockResolvedValue("ws-2");

    const { result } = await renderWorkspaces();

    await waitFor(() => expect(result.current.activeId).toBe("ws-2"));
    expect(result.current.workspaces.map((item) => item.id)).toEqual(["ws-1", "ws-2"]);
    expect(getMock).toHaveBeenCalledWith("lastOpenedWorkspaceId");
  });

  it("ignores a saved workspace that no longer exists", async () => {
    listMock.mockResolvedValue([workspace("ws-1")]);
    getMock.mockResolvedValue("deleted");

    const { result } = await renderWorkspaces();

    await waitFor(() => expect(result.current.workspaces).toHaveLength(1));
    expect(result.current.activeId).toBeNull();
  });

  it("starts without an active workspace when settings cannot be read", async () => {
    listMock.mockResolvedValue([workspace("ws-1")]);
    getMock.mockRejectedValue(new Error("settings unavailable"));

    const { result } = await renderWorkspaces();

    await waitFor(() => expect(result.current.workspaces).toHaveLength(1));
    expect(result.current.activeId).toBeNull();
  });

  it("exposes an error when the initial load fails", async () => {
    listMock.mockRejectedValue(new Error("database is locked"));
    getMock.mockResolvedValue(null);

    const { result } = await renderWorkspaces();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("database is locked");
    expect(result.current.workspaces).toEqual([]);
  });
});
