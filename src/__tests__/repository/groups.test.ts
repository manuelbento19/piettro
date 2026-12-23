import { describe, expect, it } from "vitest";

import { groupRepositoryFiles } from "@/components/repository/partials/use-repository-groups";
import type { GitFileChange } from "@/types/git";

function change(overrides: Partial<GitFileChange>): GitFileChange {
  return {
    path: "file.ts",
    indexStatus: ".",
    worktreeStatus: ".",
    staged: false,
    unstaged: false,
    untracked: false,
    conflicted: false,
    ...overrides,
  };
}

describe("groupRepositoryFiles", () => {
  it("keeps staging, changes and untracked paths separate", () => {
    const groups = groupRepositoryFiles([
      change({ path: "staged.ts", staged: true }),
      change({ path: "both.ts", staged: true, unstaged: true }),
      change({ path: "changed.ts", unstaged: true }),
      change({ path: "conflict.ts", conflicted: true }),
      change({ path: "new.ts", untracked: true }),
    ]);

    expect(groups.stagedPaths).toEqual(["staged.ts", "both.ts"]);
    expect(groups.changesPaths).toEqual(["both.ts", "changed.ts", "conflict.ts"]);
    expect(groups.untrackedPaths).toEqual(["new.ts"]);
    expect(groups.stagedFiles.map((file) => file.path)).toEqual(["staged.ts", "both.ts"]);
    expect(groups.changesFiles.map((file) => file.path)).toEqual([
      "both.ts",
      "changed.ts",
      "conflict.ts",
    ]);
    expect(groups.untrackedFiles.map((file) => file.path)).toEqual(["new.ts"]);
  });
});
