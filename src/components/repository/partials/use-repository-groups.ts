import { useMemo } from "react";

import type { GitFileChange } from "@/types/git";

export function groupRepositoryFiles(files: GitFileChange[]) {
  const stagedFiles = files.filter((file) => file.staged);
  const changesFiles = files.filter(
    (file) => !file.untracked && (file.unstaged || file.conflicted),
  );
  const untrackedFiles = files.filter((file) => file.untracked);
  const uniquePaths = (items: GitFileChange[]) =>
    Array.from(new Set(items.map((file) => file.path)));

  return {
    stagedFiles,
    changesFiles,
    untrackedFiles,
    stagedPaths: uniquePaths(stagedFiles),
    changesPaths: uniquePaths(changesFiles),
    untrackedPaths: uniquePaths(untrackedFiles),
  };
}

export function useRepositoryGroups(files: GitFileChange[]) {
  return useMemo(() => groupRepositoryFiles(files), [files]);
}
