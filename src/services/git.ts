import { invoke } from "@tauri-apps/api/core";

import type { GitBranch, GitStatus } from "@/types/git";

export function status(workspaceId: string): Promise<GitStatus> {
  return invoke<GitStatus>("git_status", { workspaceId });
}

export function init(workspaceId: string): Promise<GitStatus> {
  return invoke<GitStatus>("git_init", { workspaceId });
}

export function diff(workspaceId: string, path: string, staged: boolean): Promise<string> {
  return invoke<string>("git_diff", { workspaceId, path, staged });
}

export function stage(workspaceId: string, paths: string[]): Promise<void> {
  return invoke("git_stage", { workspaceId, paths });
}

export function unstage(workspaceId: string, paths: string[]): Promise<void> {
  return invoke("git_unstage", { workspaceId, paths });
}

export function commit(workspaceId: string, message: string): Promise<string> {
  return invoke<string>("git_commit", { workspaceId, message });
}

export function branches(workspaceId: string): Promise<GitBranch[]> {
  return invoke<GitBranch[]>("git_branches", { workspaceId });
}

export function switchBranch(workspaceId: string, name: string): Promise<void> {
  return invoke("git_branch_switch", { workspaceId, name });
}

export function createBranch(workspaceId: string, name: string): Promise<void> {
  return invoke("git_branch_create", { workspaceId, name });
}

export function fetch(workspaceId: string): Promise<void> {
  return invoke("git_fetch", { workspaceId });
}

export function pull(workspaceId: string): Promise<void> {
  return invoke("git_pull", { workspaceId });
}

export function push(workspaceId: string): Promise<void> {
  return invoke("git_push", { workspaceId });
}
