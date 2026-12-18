import { RefreshCw } from "lucide-react";

import { RepositoryContent } from "@/components/repository/partials/content";
import { Button } from "@/components/ui/button";
import { useGitRepository } from "@/hooks/git/use-git-repository";
import { useWorkspaceOutlet } from "@/hooks/workspace/use-workspace-outlet";
import type { Workspace } from "@/types/workspace";

export function RepositoryPage() {
  const { workspace } = useWorkspaceOutlet();
  return <RepositoryView key={workspace.id} workspace={workspace} />;
}

function RepositoryView({ workspace }: { workspace: Workspace }) {
  const repo = useGitRepository(workspace.id);
  const busy = repo.loading || repo.refreshing || repo.pending !== null;
  const fileCount = repo.status?.files.length ?? 0;

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 px-6 py-5 md:px-8">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="truncate text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            {workspace.name}
          </span>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Repository</h1>
            {repo.status?.repository ? (
              <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {fileCount}
              </span>
            ) : null}
          </div>
          <p className="max-w-prose text-sm text-muted-foreground">
            Review changes, commit, and sync this workspace's Git repository.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void repo.refresh()}
        >
          <RefreshCw className={busy ? "animate-spin" : undefined} />
          Refresh
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col p-4 md:px-8 md:pb-8">
        <RepositoryContent repo={repo} workspace={workspace} variant="page" />
      </div>
    </div>
  );
}
