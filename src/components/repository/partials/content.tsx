import { lazy, Suspense, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  FileDiff,
  FolderGit2,
  GitBranch,
  GitCommit,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { cn } from "cn";

import { BranchBar } from "@/components/repository/partials/branch-bar";
import { FileSection } from "@/components/repository/partials/file-section";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { GitRepositoryState } from "@/hooks/git/use-git-repository";
import type { GitFileChange } from "@/types/git";
import type { Workspace } from "@/types/workspace";

const DiffView = lazy(() =>
  import("@/components/repository/partials/diff-view").then((module) => ({
    default: module.DiffView,
  })),
);

type Variant = "page" | "widget";

type RepositoryContentProps = {
  repo: GitRepositoryState;
  workspace: Workspace;
  variant: Variant;
};

const EMPTY_FILES: GitFileChange[] = [];

const STYLES = {
  page: {
    root: "flex min-h-0 flex-1 flex-col gap-3",
    loading:
      "flex flex-1 items-center justify-center [&_svg]:size-5 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    notice: "flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center",
    noticeIcon: "flex size-12 items-center justify-center rounded-xl border [&_svg]:size-6",
    noticeWidth: "max-w-md",
    title: "text-sm font-medium",
    description: "text-xs text-muted-foreground",
    alert:
      "flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive",
    branch: "",
    clean:
      "flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/80 bg-card/40 px-6 text-center",
    cleanIcon:
      "flex size-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 [&_svg]:size-6",
    files:
      "grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:grid-rows-1",
    list: "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card",
    listScroll: "min-h-0 flex-1 max-h-[50vh] overflow-y-auto",
    diffPlaceholder:
      "flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground",
    diffPlaceholderTitle: "text-sm text-foreground",
    diffPlaceholderText: "text-xs",
    commit: "border-t border-border/70 p-3",
    diffCard: "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card",
    diffHeader: "flex items-center gap-2 border-b border-border/70 px-3 py-2",
    diffLoading:
      "flex flex-1 items-center justify-center [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    diffError: "flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center",
    diffBody: "min-h-0 flex-1",
    diffBodyContent: "max-h-[65vh]",
    diffEmpty: "flex flex-1 items-center justify-center px-6 text-center",
  },
  widget: {
    root: "flex min-h-0 flex-col",
    loading:
      "flex items-center justify-center px-6 py-10 [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    notice: "flex flex-col items-center justify-center gap-3 px-5 py-7 text-center",
    noticeIcon: "flex size-10 items-center justify-center rounded-xl border [&_svg]:size-5",
    noticeWidth: "max-w-xs",
    title: "text-[12px] font-medium",
    description: "text-[11px] text-muted-foreground",
    alert:
      "mx-2 mt-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive",
    branch: "p-2",
    clean:
      "flex flex-col items-center justify-center gap-2 border-t border-border/60 px-5 py-7 text-center",
    cleanIcon:
      "flex size-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 [&_svg]:size-4",
    files: "flex max-h-[260px] flex-col overflow-y-auto border-y border-border/60",
    list: "",
    listScroll: "",
    diffPlaceholder: "",
    diffPlaceholderTitle: "",
    diffPlaceholderText: "",
    commit: "flex flex-col gap-2 p-3",
    diffCard: "flex flex-col border-t border-border/60",
    diffHeader: "flex items-center gap-1.5 border-t border-border/60 px-2 py-1.5",
    diffLoading:
      "flex max-h-[260px] min-h-32 items-center justify-center border-t border-border/60 [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    diffError:
      "flex max-h-[260px] min-h-32 flex-col items-center justify-center gap-2 border-t border-border/60 px-4 text-center",
    diffBody: "border-t border-border/60",
    diffBodyContent: "max-h-[260px]",
    diffEmpty:
      "flex max-h-[260px] min-h-32 items-center justify-center border-t border-border/60 px-4 text-center",
  },
} as const;

function Loading({ variant }: { variant: Variant }) {
  return (
    <div className={STYLES[variant].loading}>
      <LoaderCircle />
    </div>
  );
}

function Notice({
  variant,
  icon,
  title,
  description,
  actions,
  tone = "muted",
}: {
  variant: Variant;
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: "muted" | "destructive";
}) {
  const styles = STYLES[variant];
  return (
    <div className={styles.notice}>
      <span
        className={cn(
          styles.noticeIcon,
          tone === "destructive"
            ? "border-destructive/40 bg-destructive/10 text-destructive"
            : "bg-muted/60 text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <div className={cn("flex flex-col gap-1", styles.noticeWidth)}>
        <p className={styles.title}>{title}</p>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

function CleanState({ variant }: { variant: Variant }) {
  const styles = STYLES[variant];
  return (
    <div className={styles.clean}>
      <span className={styles.cleanIcon}>
        <Check className="text-emerald-600 dark:text-emerald-400" />
      </span>
      <div className="flex flex-col gap-1">
        <p className={styles.title}>Working tree clean</p>
        <p className={styles.description}>No staged, modified, or untracked files.</p>
      </div>
    </div>
  );
}

function FileSections({
  repo,
  stagedFiles,
  changesFiles,
  untrackedFiles,
  stagedPaths,
  unstagedPaths,
  selectedPath,
  selectedStaged,
}: {
  repo: GitRepositoryState;
  stagedFiles: GitFileChange[];
  changesFiles: GitFileChange[];
  untrackedFiles: GitFileChange[];
  stagedPaths: string[];
  unstagedPaths: string[];
  selectedPath: string | null;
  selectedStaged: boolean;
}) {
  const { pending, selectFile, stage, unstage } = repo;
  const groups = [
    {
      title: "Staged",
      files: stagedFiles,
      staged: true,
      paths: stagedPaths,
      onAll: () => void unstage(stagedPaths),
    },
    {
      title: "Changes",
      files: changesFiles,
      staged: false,
      paths: unstagedPaths,
      onAll: () => void stage(unstagedPaths),
    },
    {
      title: "Untracked",
      files: untrackedFiles,
      staged: false,
      paths: unstagedPaths,
      onAll: () => void stage(unstagedPaths),
    },
  ];

  return (
    <>
      {groups.map(({ title, files, staged, onAll }) => (
        <FileSection
          key={title}
          title={title}
          files={files}
          staged={staged}
          selectedPath={selectedPath}
          selectedStaged={selectedStaged}
          pending={pending}
          onSelect={(path, isStaged) => selectFile({ path, staged: isStaged })}
          onStage={(path) => void stage([path])}
          onUnstage={(path) => void unstage([path])}
          {...(staged ? { onUnstageAll: onAll } : { onStageAll: onAll })}
        />
      ))}
    </>
  );
}

function CommitForm({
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

function DiffPanel({
  variant,
  repo,
  selection,
  selectedFile,
}: {
  variant: Variant;
  repo: GitRepositoryState;
  selection: { path: string; staged: boolean };
  selectedFile: GitFileChange;
}) {
  const styles = STYLES[variant];
  const { diff, diffLoading, diffError, selectFile } = repo;
  const label = selection.staged ? "Staged" : selectedFile.untracked ? "Untracked" : "Working tree";
  const title = selectedFile.originalPath
    ? `${selectedFile.originalPath} → ${selectedFile.path}`
    : selectedFile.path;

  return (
    <div className={styles.diffCard}>
      <div className={styles.diffHeader}>
        {variant === "widget" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Back to changes"
            title="Back to changes"
            onClick={() => selectFile(null)}
          >
            <ArrowLeft />
          </Button>
        ) : (
          <FileDiff className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={title}>
          {selectedFile.originalPath ? (
            <>
              <span className="text-muted-foreground">{selectedFile.originalPath} → </span>
              {selectedFile.path}
            </>
          ) : (
            selectedFile.path
          )}
        </span>
        <span className="shrink-0 rounded-full border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      {diffLoading ? (
        <div className={styles.diffLoading}>
          <LoaderCircle />
        </div>
      ) : diffError ? (
        <div className={styles.diffError}>
          <CircleAlert className="size-4 text-destructive" />
          <p className="text-[11px] text-muted-foreground">{diffError}</p>
          <Button type="button" variant="outline" size="xs" onClick={() => selectFile(selection)}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      ) : diff ? (
        <Suspense
          fallback={
            <div className={styles.diffLoading}>
              <LoaderCircle />
            </div>
          }
        >
          <DiffView
            diff={diff}
            className={styles.diffBody}
            contentClassName={styles.diffBodyContent}
          />
        </Suspense>
      ) : (
        <div className={styles.diffEmpty}>
          <p className="text-[11px] text-muted-foreground">No changes to show.</p>
        </div>
      )}
    </div>
  );
}

export function RepositoryContent({ repo, workspace, variant }: RepositoryContentProps) {
  const [message, setMessage] = useState("");
  const styles = STYLES[variant];
  const {
    status,
    branches,
    loading,
    refreshing,
    error,
    pending,
    selection,
    refresh,
    init,
    switchBranch,
    createBranch,
    fetch: fetchRemote,
    pull,
    push,
  } = repo;

  const files = status?.files ?? EMPTY_FILES;
  const { stagedFiles, changesFiles, untrackedFiles, stagedPaths, unstagedPaths } = useMemo(() => {
    const stagedFiles = files.filter((file) => file.staged);
    const changesFiles = files.filter(
      (file) => !file.untracked && (file.unstaged || file.conflicted),
    );
    const untrackedFiles = files.filter((file) => file.untracked);
    const stagedPaths = Array.from(new Set(stagedFiles.map((file) => file.path)));
    const unstagedPaths = Array.from(
      new Set(
        files
          .filter((file) => file.unstaged || file.untracked || file.conflicted)
          .map((file) => file.path),
      ),
    );
    return { stagedFiles, changesFiles, untrackedFiles, stagedPaths, unstagedPaths };
  }, [files]);
  const selectedFile = selection
    ? (files.find((file) => file.path === selection.path) ?? null)
    : null;
  const canCommit =
    message.trim().length > 0 && stagedPaths.length > 0 && pending === null && !loading;

  if (loading && !status) return <Loading variant={variant} />;

  if (!status && error) {
    return (
      <Notice
        variant={variant}
        tone="destructive"
        icon={<CircleAlert />}
        title="Could not load repository status."
        description={error}
        actions={
          <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void refresh()}>
            <RefreshCw className={refreshing ? "animate-spin" : undefined} />
            Try again
          </Button>
        }
      />
    );
  }

  if (!status) return <Loading variant={variant} />;

  if (!status.repository) {
    return (
      <Notice
        variant={variant}
        icon={<FolderGit2 />}
        title="Not a Git repository"
        description={
          variant === "page" ? (
            <>
              Initialize a Git repository in{" "}
              <span className="font-mono text-foreground/80">{workspace.projectPath}</span> to track
              changes here.
            </>
          ) : (
            "Initialize Git in this workspace folder to track changes."
          )
        }
        actions={
          <>
            <Button size="sm" disabled={pending !== null || refreshing} onClick={() => void init()}>
              {pending === "init" ? <LoaderCircle className="animate-spin" /> : <GitBranch />}
              Initialize repository
            </Button>
            {variant === "page" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                <RefreshCw className={refreshing ? "animate-spin" : undefined} />
                Refresh
              </Button>
            ) : null}
          </>
        }
      />
    );
  }

  const sections = (
    <FileSections
      repo={repo}
      stagedFiles={stagedFiles}
      changesFiles={changesFiles}
      untrackedFiles={untrackedFiles}
      stagedPaths={stagedPaths}
      unstagedPaths={unstagedPaths}
      selectedPath={selection?.path ?? null}
      selectedStaged={selection?.staged ?? false}
    />
  );
  const commitForm = (
    <CommitForm
      variant={variant}
      repo={repo}
      message={message}
      setMessage={setMessage}
      stagedPaths={stagedPaths}
      canCommit={canCommit}
    />
  );

  return (
    <div className={styles.root}>
      {error ? (
        <div role="alert" className={styles.alert}>
          <CircleAlert className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <div className={styles.branch}>
        <BranchBar
          status={status}
          branches={branches}
          pending={pending}
          onSwitchBranch={switchBranch}
          onCreateBranch={createBranch}
          onFetch={() => void fetchRemote()}
          onPull={() => void pull()}
          onPush={() => void push()}
        />
      </div>

      {files.length === 0 ? (
        <CleanState variant={variant} />
      ) : variant === "widget" ? (
        selection && selectedFile ? (
          <DiffPanel
            variant="widget"
            repo={repo}
            selection={selection}
            selectedFile={selectedFile}
          />
        ) : (
          <>
            <div className={styles.files}>{sections}</div>
            {commitForm}
          </>
        )
      ) : (
        <div className={styles.files}>
          <div className={styles.list}>
            <div className={styles.listScroll}>{sections}</div>
            {commitForm}
          </div>
          {selection && selectedFile ? (
            <DiffPanel
              variant="page"
              repo={repo}
              selection={selection}
              selectedFile={selectedFile}
            />
          ) : (
            <div className={styles.diffPlaceholder}>
              <FileDiff className="size-6" />
              <p className={styles.diffPlaceholderTitle}>Select a file to view its diff.</p>
              <p className={styles.diffPlaceholderText}>Staged and unstaged changes appear here.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
