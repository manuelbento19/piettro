import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { errorMessage } from "@/lib/ipc";
import * as gitService from "@/services/git";
import type { GitBranch, GitStatus } from "@/types/git";

export type GitSelection = {
  path: string;
  staged: boolean;
};

function sameSelection(a: GitSelection | null, b: GitSelection | null): boolean {
  return a?.path === b?.path && a?.staged === b?.staged;
}

function normalizeSelection(current: GitSelection | null, status: GitStatus): GitSelection | null {
  if (!current) return null;
  const entry = status.files.find((file) => file.path === current.path);
  if (!entry) return null;
  if (!entry.staged && !entry.unstaged && !entry.untracked && !entry.conflicted) return null;
  if (entry.conflicted) return { path: entry.path, staged: false };
  if (current.staged && !entry.staged) return { path: entry.path, staged: false };
  if (!current.staged && !entry.unstaged && !entry.untracked && !entry.conflicted && entry.staged) {
    return { path: entry.path, staged: true };
  }
  return { path: entry.path, staged: current.staged };
}

export type GitRepositoryOptions = {
  refreshOnFocus?: boolean;
};

export function useGitRepository(
  workspaceId: string,
  { refreshOnFocus = true }: GitRepositoryOptions = {},
) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [selection, setSelection] = useState<GitSelection | null>(null);
  const [diff, setDiff] = useState("");
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);

  const requestRef = useRef(0);
  const diffRequestRef = useRef(0);
  const pendingRef = useRef<string | null>(null);
  const selectionRef = useRef<GitSelection | null>(null);

  const loadDiff = useCallback(
    async (target: GitSelection | null) => {
      const requestId = ++diffRequestRef.current;
      if (!target) {
        setDiff("");
        setDiffLoading(false);
        setDiffError(null);
        return;
      }
      setDiffLoading(true);
      setDiffError(null);
      try {
        const text = await gitService.diff(workspaceId, target.path, target.staged);
        if (requestId === diffRequestRef.current) {
          setDiff(text);
        }
      } catch (err) {
        if (requestId === diffRequestRef.current) {
          setDiff("");
          setDiffError(errorMessage(err));
        }
      } finally {
        if (requestId === diffRequestRef.current) {
          setDiffLoading(false);
        }
      }
    },
    [workspaceId],
  );

  const selectFile = useCallback(
    (target: GitSelection | null) => {
      setSelection(target);
      selectionRef.current = target;
      void loadDiff(target);
    },
    [loadDiff],
  );

  const refresh = useCallback(async (): Promise<GitStatus | null> => {
    const requestId = ++requestRef.current;
    setRefreshing(true);
    try {
      const nextStatus = await gitService.status(workspaceId);
      const nextBranches = nextStatus.repository ? await gitService.branches(workspaceId) : [];
      if (requestId !== requestRef.current) return null;
      const previous = selectionRef.current;
      const nextSelection = normalizeSelection(previous, nextStatus);
      if (!sameSelection(previous, nextSelection)) {
        setSelection(nextSelection);
        selectionRef.current = nextSelection;
      }
      setStatus(nextStatus);
      setBranches(nextBranches);
      setError(null);
      if (nextSelection) {
        void loadDiff(nextSelection);
      } else if (previous) {
        void loadDiff(null);
      }
      return nextStatus;
    } catch (err) {
      if (requestId === requestRef.current) {
        setError(errorMessage(err));
      }
      return null;
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [loadDiff, workspaceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => {
      window.clearTimeout(timer);
      requestRef.current += 1;
      diffRequestRef.current += 1;
    };
  }, [refresh]);

  useEffect(() => {
    if (!refreshOnFocus) return;
    const onFocus = () => {
      if (pendingRef.current) return;
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh, refreshOnFocus]);

  const run = useCallback(
    async (kind: string, task: () => Promise<unknown>, success?: string): Promise<boolean> => {
      if (pendingRef.current) return false;
      pendingRef.current = kind;
      setPending(kind);
      try {
        await task();
        if (success) toast.success(success);
        await refresh();
        return true;
      } catch (err) {
        toast.error(errorMessage(err));
        return false;
      } finally {
        pendingRef.current = null;
        setPending(null);
      }
    },
    [refresh],
  );

  const initRepository = useCallback(
    () => run("init", () => gitService.init(workspaceId), "Git repository initialized"),
    [run, workspaceId],
  );

  const stage = useCallback(
    (paths: string[]) => run("stage", () => gitService.stage(workspaceId, paths)),
    [run, workspaceId],
  );

  const unstage = useCallback(
    (paths: string[]) => run("unstage", () => gitService.unstage(workspaceId, paths)),
    [run, workspaceId],
  );

  const commit = useCallback(
    (message: string) =>
      run("commit", () => gitService.commit(workspaceId, message), "Commit created"),
    [run, workspaceId],
  );

  const switchBranch = useCallback(
    (name: string) =>
      run("branch", () => gitService.switchBranch(workspaceId, name), `Switched to ${name}`),
    [run, workspaceId],
  );

  const createBranch = useCallback(
    (name: string) =>
      run("branch", () => gitService.createBranch(workspaceId, name), `Created branch ${name}`),
    [run, workspaceId],
  );

  const fetchRemote = useCallback(
    () => run("fetch", () => gitService.fetch(workspaceId), "Fetched"),
    [run, workspaceId],
  );

  const pull = useCallback(
    () => run("pull", () => gitService.pull(workspaceId), "Pulled"),
    [run, workspaceId],
  );

  const push = useCallback(
    () => run("push", () => gitService.push(workspaceId), "Pushed"),
    [run, workspaceId],
  );

  return {
    status,
    branches,
    loading,
    refreshing,
    error,
    pending,
    selection,
    diff,
    diffLoading,
    diffError,
    refresh,
    selectFile,
    init: initRepository,
    stage,
    unstage,
    commit,
    switchBranch,
    createBranch,
    fetch: fetchRemote,
    pull,
    push,
  };
}

export type GitRepositoryState = ReturnType<typeof useGitRepository>;
