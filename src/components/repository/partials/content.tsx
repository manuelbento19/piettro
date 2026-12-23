import { lazy, Suspense, useState } from "react";
import {
  ArrowLeft,
  CircleAlert,
  FileDiff,
  FolderGit2,
  GitBranch,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import { BranchBar } from "@/components/repository/partials/branch-bar";
import { FileSection } from "@/components/repository/partials/file-section";
import { Button } from "@/components/ui/button";

import { CommitForm } from "./commit-form";
import { STYLES, type Variant } from "./content-styles";
import { CleanState, Loading, Notice } from "./states";
import { useRepositoryGroups } from "./use-repository-groups";
import type { GitRepositoryState } from "@/hooks/git/use-git-repository";
import type { GitFileChange } from "@/types/git";
import type { Workspace } from "@/types/workspace";

const DiffView = lazy(() =>
  import("@/components/repository/partials/diff-view").then((module) => ({
    default: module.DiffView,
  })),
);

type RepositoryContentProps = {
  repo: GitRepositoryState;
  workspace: Workspace;
  variant: Variant;
};

const EMPTY_FILES: GitFileChange[] = [];

function FileSections({
  repo,
  stagedFiles,
  changesFiles,
  untrackedFiles,
  stagedPaths,
  changesPaths,
  untrackedPaths,
  selectedPath,
  selectedStaged,
}: {
  repo: GitRepositoryState;
  stagedFiles: GitFileChange[];
  changesFiles: GitFileChange[];
  untrackedFiles: GitFileChange[];
  stagedPaths: string[];
  changesPaths: string[];
  untrackedPaths: string[];
  selectedPath: string | null;
  selectedStaged: boolean;
}) {
  const { pending, selectFile, stage, unstage } = repo;
  const groups = [
    {
      title: "Staged",
      files: stagedFiles,
      staged: true,
      onAll: () => void unstage(stagedPaths),
    },
    {
      title: "Changes",
      files: changesFiles,
      staged: false,
      onAll: () => void stage(changesPaths),
    },
    {
      title: "Untracked",
      files: untrackedFiles,
      staged: false,
      onAll: () => void stage(untrackedPaths),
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
  const { stagedFiles, changesFiles, untrackedFiles, stagedPaths, changesPaths, untrackedPaths } =
    useRepositoryGroups(files);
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
      changesPaths={changesPaths}
      untrackedPaths={untrackedPaths}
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
