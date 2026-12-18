import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  branchesMock,
  commitMock,
  createBranchMock,
  diffMock,
  errorToastMock,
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
  errorToastMock: vi.fn(),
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
vi.mock("@/hooks/workspace/use-workspace-outlet", () => ({
  useWorkspaceOutlet: () => ({
    workspace: {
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
    },
  }),
}));
vi.mock("sonner", () => ({
  toast: { success: successToastMock, error: errorToastMock },
}));

import { RepositoryPage } from "@/components/repository/page";
import type { GitStatus } from "@/types/git";

const repositoryStatus: GitStatus = {
  repository: true,
  root: "/tmp/piettro",
  branch: "main",
  detached: false,
  upstream: "origin/main",
  ahead: 0,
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

beforeEach(() => {
  vi.clearAllMocks();
  statusMock.mockResolvedValue(repositoryStatus);
  branchesMock.mockResolvedValue([
    { name: "main", current: true },
    { name: "feature", current: false },
  ]);
  initMock.mockResolvedValue(undefined);
  diffMock.mockResolvedValue(
    "diff --git a/src/app.ts b/src/app.ts\n--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-old\n+new",
  );
  stageMock.mockResolvedValue(undefined);
  unstageMock.mockResolvedValue(undefined);
  commitMock.mockResolvedValue("abc123");
  switchBranchMock.mockResolvedValue(undefined);
  createBranchMock.mockResolvedValue(undefined);
  fetchMock.mockResolvedValue(undefined);
  pullMock.mockResolvedValue(undefined);
  pushMock.mockResolvedValue(undefined);
});

describe("RepositoryPage", () => {
  it("initializes a repository when the workspace is not a Git repository", async () => {
    const empty: GitStatus = {
      repository: false,
      detached: false,
      ahead: 0,
      behind: 0,
      files: [],
    };
    statusMock.mockResolvedValueOnce(empty).mockResolvedValue(repositoryStatus);

    render(<RepositoryPage />);

    expect(await screen.findByText("Not a Git repository")).toBeInTheDocument();
    expect(screen.getByText("/tmp/piettro")).toBeInTheDocument();
    expect(branchesMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Initialize repository" }));

    await waitFor(() => expect(initMock).toHaveBeenCalledWith("ws-1"));
    await waitFor(() =>
      expect(successToastMock).toHaveBeenCalledWith("Git repository initialized"),
    );
    expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();
    expect(branchesMock).toHaveBeenCalledWith("ws-1");
  });

  it("shows status errors and retries", async () => {
    statusMock.mockRejectedValueOnce(new Error("git unavailable"));

    render(<RepositoryPage />);

    expect(await screen.findByText("Could not load repository status.")).toBeInTheDocument();
    expect(screen.getByText("git unavailable")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();
    expect(statusMock).toHaveBeenCalledTimes(2);
  });

  it("shows a clean working tree", async () => {
    statusMock.mockResolvedValue({
      repository: true,
      root: "/tmp/piettro",
      branch: "main",
      detached: false,
      ahead: 0,
      behind: 0,
      files: [],
    });

    render(<RepositoryPage />);

    expect(await screen.findByText("Working tree clean")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Commit/ })).not.toBeInTheDocument();
  });

  it("lists files, loads diffs, stages, unstages, and commits", async () => {
    render(<RepositoryPage />);

    const changed = await screen.findByRole("treeitem", { name: "src/app.ts" });
    expect(screen.getByRole("treeitem", { name: "staged.txt" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "new.txt" })).toBeInTheDocument();
    expect(screen.getByText("main")).toBeInTheDocument();
    expect(screen.getByText("→ origin/main")).toBeInTheDocument();

    fireEvent.click(changed);
    expect(await screen.findByText("+new")).toBeInTheDocument();
    expect(screen.getByText("-old")).toBeInTheDocument();
    expect(diffMock).toHaveBeenCalledWith("ws-1", "src/app.ts", false);
    expect(screen.getByText("Working tree")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Stage src/app.ts" }));
    await waitFor(() => expect(stageMock).toHaveBeenCalledWith("ws-1", ["src/app.ts"]));

    fireEvent.click(screen.getByRole("button", { name: "Unstage all" }));
    await waitFor(() => expect(unstageMock).toHaveBeenCalledWith("ws-1", ["staged.txt"]));

    const commitButton = screen.getByRole("button", { name: /Commit/ });
    expect(commitButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Commit message"), {
      target: { value: "Add repository page" },
    });
    expect(commitButton).not.toBeDisabled();

    fireEvent.click(commitButton);
    await waitFor(() => expect(commitMock).toHaveBeenCalledWith("ws-1", "Add repository page"));
    await waitFor(() => expect(successToastMock).toHaveBeenCalledWith("Commit created"));
    expect(screen.getByLabelText("Commit message")).toHaveValue("");
  });

  it("collapses and expands file folders", async () => {
    render(<RepositoryPage />);

    await screen.findByRole("treeitem", { name: "src/app.ts" });
    const folder = screen.getByRole("treeitem", { name: "src" });
    expect(folder).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(folder);
    await waitFor(() =>
      expect(screen.queryByRole("treeitem", { name: "src/app.ts" })).not.toBeInTheDocument(),
    );
    expect(folder).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(folder);
    expect(await screen.findByRole("treeitem", { name: "src/app.ts" })).toBeInTheDocument();
    expect(folder).toHaveAttribute("aria-expanded", "true");
  });

  it("creates a branch from the branch dropdown popover", async () => {
    render(<RepositoryPage />);

    await screen.findByRole("treeitem", { name: "src/app.ts" });

    const openCreatePopover = async () => {
      const trigger = screen.getByText("main").closest("button");
      expect(trigger).not.toBeNull();
      fireEvent.pointerDown(trigger!, { button: 0, ctrlKey: false, pointerType: "mouse" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "New branch…" }));
      const dialog = await screen.findByRole("dialog", { name: "Create branch" });
      return { dialog, input: within(dialog).getByLabelText("New branch name"), trigger: trigger! };
    };

    const first = await openCreatePopover();
    expect(first.input).toHaveFocus();
    fireEvent.change(first.input, { target: { value: "discarded-name" } });
    fireEvent.click(within(first.dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create branch" })).not.toBeInTheDocument(),
    );
    expect(first.trigger).toHaveFocus();

    const second = await openCreatePopover();
    expect(second.input).toHaveValue("");
    const createButton = within(second.dialog).getByRole("button", { name: "Create" });
    expect(createButton).toBeDisabled();
    fireEvent.change(second.input, { target: { value: "   " } });
    expect(createButton).toBeDisabled();
    fireEvent.change(second.input, { target: { value: " feature/new " } });
    expect(createButton).not.toBeDisabled();
    fireEvent.click(createButton);

    await waitFor(() => expect(createBranchMock).toHaveBeenCalledWith("ws-1", "feature/new"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create branch" })).not.toBeInTheDocument(),
    );
    expect(second.trigger).toHaveFocus();
  });

  it("closes the branch creation popover with Escape, outside clicks, and the branch trigger", async () => {
    render(<RepositoryPage />);

    await screen.findByRole("treeitem", { name: "src/app.ts" });
    const trigger = screen.getByText("main").closest("button")!;

    const openCreatePopover = async () => {
      fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "New branch…" }));
      const dialog = await screen.findByRole("dialog", { name: "Create branch" });
      return { dialog, input: within(dialog).getByLabelText("New branch name") };
    };

    const escapeCheck = await openCreatePopover();
    fireEvent.keyDown(escapeCheck.input, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create branch" })).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();

    await openCreatePopover();
    fireEvent.pointerDown(document.body, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create branch" })).not.toBeInTheDocument(),
    );

    await openCreatePopover();
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create branch" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("runs fetch, pull, and push actions and refreshes on focus", async () => {
    render(<RepositoryPage />);

    await screen.findByRole("treeitem", { name: "src/app.ts" });
    expect(statusMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Fetch" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("ws-1"));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole("button", { name: "Pull" }));
    await waitFor(() => expect(pullMock).toHaveBeenCalledWith("ws-1"));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(3));

    fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("ws-1"));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(4));

    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(5));
  });
});
