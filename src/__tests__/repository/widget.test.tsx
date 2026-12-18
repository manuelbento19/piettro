import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  branchesMock,
  commitMock,
  createBranchMock,
  diffMock,
  fetchMock,
  initMock,
  pullMock,
  pushMock,
  stageMock,
  statusMock,
  successToastMock,
  switchBranchMock,
  unstageMock,
} = vi.hoisted(() => ({
  branchesMock: vi.fn(),
  commitMock: vi.fn(),
  createBranchMock: vi.fn(),
  diffMock: vi.fn(),
  fetchMock: vi.fn(),
  initMock: vi.fn(),
  pullMock: vi.fn(),
  pushMock: vi.fn(),
  stageMock: vi.fn(),
  statusMock: vi.fn(),
  successToastMock: vi.fn(),
  switchBranchMock: vi.fn(),
  unstageMock: vi.fn(),
}));

vi.mock("@/services/git", () => ({
  status: statusMock,
  init: initMock,
  diff: diffMock,
  stage: stageMock,
  unstage: unstageMock,
  commit: commitMock,
  branches: branchesMock,
  switchBranch: switchBranchMock,
  createBranch: createBranchMock,
  fetch: fetchMock,
  pull: pullMock,
  push: pushMock,
}));
vi.mock("sonner", () => ({
  toast: { success: successToastMock, error: vi.fn() },
}));

import { RepositoryPopover } from "@/components/canvas/partials/repository";
import type { GitStatus } from "@/types/git";
import type { Workspace } from "@/types/workspace";

const workspace: Workspace = {
  id: "ws-1",
  name: "Piettro",
  projectPath: "/tmp/piettro",
  viewportX: 0,
  viewportY: 0,
  viewportZoom: 1,
  createdAt: "",
  updatedAt: "",
  lastOpenedAt: null,
  icon: null,
  color: null,
};

const repositoryStatus: GitStatus = {
  repository: true,
  root: "/tmp/piettro",
  branch: "main",
  detached: false,
  upstream: "origin/main",
  ahead: 1,
  behind: 0,
  files: [
    {
      path: "staged.txt",
      indexStatus: "A",
      worktreeStatus: ".",
      staged: true,
      unstaged: false,
      untracked: false,
      conflicted: false,
    },
    {
      path: "src/app.ts",
      indexStatus: ".",
      worktreeStatus: "M",
      staged: false,
      unstaged: true,
      untracked: false,
      conflicted: false,
    },
    {
      path: "new.txt",
      indexStatus: "?",
      worktreeStatus: "?",
      staged: false,
      unstaged: true,
      untracked: true,
      conflicted: false,
    },
  ],
};

function renderWidget() {
  return render(
    <MemoryRouter>
      <RepositoryPopover workspace={workspace} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  statusMock.mockResolvedValue(repositoryStatus);
  branchesMock.mockResolvedValue([{ name: "main", current: true }]);
  diffMock.mockResolvedValue("diff --git a/src/app.ts b/src/app.ts\n@@ -1 +1 @@\n-old\n+new");
  initMock.mockResolvedValue(undefined);
  stageMock.mockResolvedValue(undefined);
  unstageMock.mockResolvedValue(undefined);
  commitMock.mockResolvedValue("abc123");
  switchBranchMock.mockResolvedValue(undefined);
  createBranchMock.mockResolvedValue(undefined);
  fetchMock.mockResolvedValue(undefined);
  pullMock.mockResolvedValue(undefined);
  pushMock.mockResolvedValue(undefined);
});

describe("RepositoryPopover", () => {
  it("shows the changed file count and opens the widget with files, diffs, and commit", async () => {
    renderWidget();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open repository widget" })).toHaveTextContent("3"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Open repository widget" }));

    const changed = await screen.findByRole("treeitem", { name: "src/app.ts" });
    expect(screen.getByRole("treeitem", { name: "staged.txt" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "new.txt" })).toBeInTheDocument();

    fireEvent.click(changed);
    expect(await screen.findByText("+new")).toBeInTheDocument();
    expect(diffMock).toHaveBeenCalledWith("ws-1", "src/app.ts", false);

    fireEvent.click(screen.getByRole("button", { name: "Back to changes" }));
    expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Commit message"), {
      target: { value: "Add canvas repository widget" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Commit" }));

    await waitFor(() =>
      expect(commitMock).toHaveBeenCalledWith("ws-1", "Add canvas repository widget"),
    );
    await waitFor(() => expect(successToastMock).toHaveBeenCalledWith("Commit created"));
  });

  it("opens and closes repeatedly without extra refreshes", async () => {
    render(
      <MemoryRouter>
        <StrictMode>
          <RepositoryPopover workspace={workspace} />
        </StrictMode>
      </MemoryRouter>,
    );

    const trigger = await screen.findByRole("button", { name: "Open repository widget" });
    await waitFor(() => expect(trigger).toHaveTextContent("3"));
    const initialStatusCalls = statusMock.mock.calls.length;
    const initialBranchCalls = branchesMock.mock.calls.length;

    for (let index = 0; index < 3; index++) {
      fireEvent.click(trigger);
      expect(await screen.findByRole("dialog", { name: "Repository widget" })).toBeInTheDocument();
      expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Repository widget" })).not.toBeInTheDocument(),
      );
    }

    expect(statusMock).toHaveBeenCalledTimes(initialStatusCalls);
    expect(branchesMock).toHaveBeenCalledTimes(initialBranchCalls);
  });

  it("refreshes on window focus only while open", async () => {
    renderWidget();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open repository widget" })).toHaveTextContent("3"),
    );
    expect(statusMock).toHaveBeenCalledTimes(1);
    expect(branchesMock).toHaveBeenCalledTimes(1);

    fireEvent(window, new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(statusMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Open repository widget" }));
    await screen.findByRole("dialog", { name: "Repository widget" });
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(2));
    expect(branchesMock).toHaveBeenCalledTimes(2);
  });

  it("initializes a repository from the widget", async () => {
    const empty: GitStatus = {
      repository: false,
      detached: false,
      ahead: 0,
      behind: 0,
      files: [],
    };
    statusMock.mockResolvedValueOnce(empty).mockResolvedValue(repositoryStatus);

    renderWidget();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open repository widget" })).toHaveTextContent("–"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Open repository widget" }));

    const dialog = await screen.findByRole("dialog", { name: "Repository widget" });
    expect(
      within(dialog).getByText("Initialize Git in this workspace folder to track changes."),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Initialize repository" }));

    await waitFor(() => expect(initMock).toHaveBeenCalledWith("ws-1"));
    await waitFor(() =>
      expect(successToastMock).toHaveBeenCalledWith("Git repository initialized"),
    );
    expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();
  });
});
