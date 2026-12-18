import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, GitBranch, LoaderCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useGitRepository } from "@/hooks/git/use-git-repository";
import type { Workspace } from "@/types/workspace";

const RepositoryContent = lazy(() =>
  import("@/components/repository/partials/content").then((module) => ({
    default: module.RepositoryContent,
  })),
);

export function RepositoryPopover({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState(false);
  const repo = useGitRepository(workspace.id, { refreshOnFocus: open });
  const { status, loading, error, pending, refreshing } = repo;
  const busy = loading || refreshing || pending !== null;
  const badge = loading ? "…" : status?.repository ? status.files.length : "–";
  const subtitle = !status
    ? loading
      ? "Checking status…"
      : error
        ? "Could not load status"
        : "Loading…"
    : !status.repository
      ? "Not a Git repository"
      : status.detached
        ? "Detached HEAD"
        : `${status.branch ?? "No branch"}${status.upstream ? ` · → ${status.upstream}` : ""}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-8 gap-1.5 rounded-xl border border-border/70 bg-popover px-2.5 text-xs font-medium text-muted-foreground shadow-[0_24px_48px_-30px_rgba(0,0,0,0.85)] hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
          aria-label="Open repository widget"
          title="Repository"
        >
          <GitBranch className="size-3.5" />
          <span className="hidden sm:inline">Repo</span>
          <span className="rounded-full border border-border/70 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] tabular-nums">
            {badge}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[420px] max-w-[calc(100vw-2rem)] p-0"
        aria-label="Repository widget"
      >
        <div className="flex max-h-[min(70vh,640px)] flex-col">
          <div className="flex items-start gap-2.5 border-b border-border/70 px-4 py-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
              <GitBranch className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">Repository</p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{subtitle}</p>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-7 shrink-0 gap-1 px-2 text-[11px]"
            >
              <Link to="/repository" aria-label="Open repository page">
                <ArrowUpRight className="size-3.5" />
                Open
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label="Refresh repository"
              title="Refresh"
              onClick={() => void repo.refresh()}
            >
              <RefreshCw className={busy ? "size-3.5 animate-spin" : "size-3.5"} />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Suspense
              fallback={
                <div className="flex items-center justify-center px-6 py-10">
                  <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
                </div>
              }
            >
              <RepositoryContent repo={repo} workspace={workspace} variant="widget" />
            </Suspense>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
