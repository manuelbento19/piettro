import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import * as gitService from "@/services/git";

beforeEach(() => {
  invokeMock.mockReset();
  invokeMock.mockResolvedValue(undefined);
});

describe("git service", () => {
  it("maps repository commands and arguments to Tauri invokes", async () => {
    await gitService.status("ws-1");
    await gitService.init("ws-1");
    await gitService.diff("ws-1", "src/app.ts", true);
    await gitService.stage("ws-1", ["a.txt", "b.txt"]);
    await gitService.unstage("ws-1", ["a.txt"]);
    await gitService.commit("ws-1", "feat: add repository page");
    await gitService.branches("ws-1");
    await gitService.switchBranch("ws-1", "feature");
    await gitService.createBranch("ws-1", "fix");
    await gitService.fetch("ws-1");
    await gitService.pull("ws-1");
    await gitService.push("ws-1");

    expect(invokeMock.mock.calls).toEqual([
      ["git_status", { workspaceId: "ws-1" }],
      ["git_init", { workspaceId: "ws-1" }],
      ["git_diff", { workspaceId: "ws-1", path: "src/app.ts", staged: true }],
      ["git_stage", { workspaceId: "ws-1", paths: ["a.txt", "b.txt"] }],
      ["git_unstage", { workspaceId: "ws-1", paths: ["a.txt"] }],
      ["git_commit", { workspaceId: "ws-1", message: "feat: add repository page" }],
      ["git_branches", { workspaceId: "ws-1" }],
      ["git_branch_switch", { workspaceId: "ws-1", name: "feature" }],
      ["git_branch_create", { workspaceId: "ws-1", name: "fix" }],
      ["git_fetch", { workspaceId: "ws-1" }],
      ["git_pull", { workspaceId: "ws-1" }],
      ["git_push", { workspaceId: "ws-1" }],
    ]);
  });
});
