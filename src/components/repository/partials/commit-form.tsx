import type { FormEvent } from "react";
import { GitCommit, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { GitRepositoryState } from "@/hooks/git/use-git-repository";

import type { Variant } from "./content-styles";

export function CommitForm({
  variant,
  repo,
  message,
  setMessage,
  stagedPaths,
  canCommit,
}: {
  variant: Variant;
  repo: GitRepositoryState;
  message: string;
  setMessage: (message: string) => void;
  stagedPaths: string[];
  canCommit: boolean;
}) {
  const compact = variant === "widget";
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || stagedPaths.length === 0 || repo.pending !== null) return;
    if (await repo.commit(trimmed)) setMessage("");
  };
  const stagedLabel = `${stagedPaths.length} file${stagedPaths.length === 1 ? "" : "s"} staged.`;
  const hint =
    stagedPaths.length === 0
      ? compact
        ? "Stage files to commit."
        : "Stage changes before committing."
      : stagedLabel;

  return (
    <div className={compact ? "flex flex-col gap-2 p-3" : "border-t border-border/70 p-3"}>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-2">
        {compact ? null : (
          <label
            htmlFor="git-commit-message"
            className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase"
          >
            Commit message
          </label>
        )}
        <Textarea
          id={compact ? undefined : "git-commit-message"}
          aria-label={compact ? "Commit message" : undefined}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Describe your changes"
          disabled={repo.pending !== null}
          className={
            compact
              ? "min-h-14 resize-none bg-background font-mono text-xs"
              : "min-h-20 resize-none bg-background font-mono text-xs"
          }
        />
        <div className={compact ? "flex items-center gap-2" : undefined}>
          {compact ? (
            <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
              {hint}
            </span>
          ) : null}
          <Button
            type="submit"
            size="sm"
            disabled={!canCommit}
            className={compact ? "shrink-0" : "w-full"}
          >
            {repo.pending === "commit" ? <LoaderCircle className="animate-spin" /> : <GitCommit />}
            Commit{!compact && stagedPaths.length > 0 ? ` (${stagedPaths.length})` : ""}
          </Button>
        </div>
        {compact ? null : <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </form>
    </div>
  );
}
