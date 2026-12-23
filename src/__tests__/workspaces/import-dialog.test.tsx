import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ImportWorkspaceDialog } from "@/components/drawers/workspace/import";
import type { PendingWorkspaceImport } from "@/types/workspace";

const { importOneMock, openDialogMock } = vi.hoisted(() => ({
  importOneMock: vi.fn(),
  openDialogMock: vi.fn(),
}));

vi.mock("@/hooks/workspace/use-workspaces", () => ({
  useWorkspaces: () => ({ importOne: importOneMock }),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: openDialogMock }));

const pending: PendingWorkspaceImport = {
  path: "/tmp/simple-app.piettro",
  preview: {
    name: "Simple App",
    icon: "code",
    color: "cobalt",
    projectPath: "/Users/old/simple-app",
    exportedAt: "2026-01-01T00:00:00Z",
    appVersion: "1.2.2",
    counts: {
      nodes: 3,
      notes: 2,
      agents: 1,
      terminals: 1,
      browsers: 0,
      edges: 1,
      presets: 1,
      prompts: 1,
    },
  },
};

beforeEach(() => {
  importOneMock.mockReset();
  openDialogMock.mockReset();
});

describe("ImportWorkspaceDialog", () => {
  it("shows the file summary and requires a local project folder", async () => {
    const onOpenChange = vi.fn();
    render(<ImportWorkspaceDialog pending={pending} onOpenChange={onOpenChange} />);

    expect(await screen.findByText("File contents")).toBeInTheDocument();
    expect(screen.getByText("2 notes")).toBeInTheDocument();
    expect(screen.getByText("1 agents")).toBeInTheDocument();
    expect(screen.getByText(/Users\/old\/simple-app/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /import workspace/i }));

    expect(await screen.findByText("Folder path is required.")).toBeInTheDocument();
    expect(importOneMock).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("submits the picked folder and closes on success", async () => {
    const onOpenChange = vi.fn();
    importOneMock.mockResolvedValue({ id: "ws-imported" });
    openDialogMock.mockResolvedValue("/tmp/local-project");

    render(<ImportWorkspaceDialog pending={pending} onOpenChange={onOpenChange} />);

    fireEvent.click(await screen.findByRole("button", { name: /browse/i }));
    await waitFor(() =>
      expect(screen.getByPlaceholderText("Choose a folder…")).toHaveValue("/tmp/local-project"),
    );

    fireEvent.click(screen.getByRole("button", { name: /import workspace/i }));

    await waitFor(() =>
      expect(importOneMock).toHaveBeenCalledWith(pending.path, {
        name: "Simple App",
        projectPath: "/tmp/local-project",
        icon: "code",
        color: "cobalt",
      }),
    );
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("stays open when import fails", async () => {
    const onOpenChange = vi.fn();
    importOneMock.mockResolvedValue(null);
    openDialogMock.mockResolvedValue("/tmp/local-project");

    render(<ImportWorkspaceDialog pending={pending} onOpenChange={onOpenChange} />);

    fireEvent.click(await screen.findByRole("button", { name: /browse/i }));
    await waitFor(() =>
      expect(screen.getByPlaceholderText("Choose a folder…")).toHaveValue("/tmp/local-project"),
    );
    fireEvent.click(screen.getByRole("button", { name: /import workspace/i }));

    await waitFor(() => expect(importOneMock).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
