import { FileTree } from "@/components/repository/partials/file-tree";
import { Button } from "@/components/ui/button";
import type { GitFileChange } from "@/types/git";

type FileSectionProps = {
  title: string;
  files: GitFileChange[];
  staged: boolean;
  selectedPath: string | null;
  selectedStaged: boolean;
  pending: string | null;
  onSelect: (path: string, staged: boolean) => void;
  onStage: (path: string) => void;
  onUnstage: (path: string) => void;
  onStageAll?: () => void;
  onUnstageAll?: () => void;
};

export function FileSection({
  title,
  files,
  staged,
  selectedPath,
  selectedStaged,
  pending,
  onSelect,
  onStage,
  onUnstage,
  onStageAll,
  onUnstageAll,
}: FileSectionProps) {
  if (files.length === 0) return null;
  const allAction = staged ? onUnstageAll : onStageAll;
  const actionLabel = staged ? "Unstage all" : "Stage all";

  return (
    <section className="flex flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border/60 bg-card/95 px-3 py-1.5 backdrop-blur-sm">
        <span className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          {title}
        </span>
        <span className="rounded-full border border-border/70 px-1.5 font-mono text-[10px] tabular-nums text-muted-foreground">
          {files.length}
        </span>
        {allAction ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="ml-auto text-muted-foreground"
            disabled={pending !== null}
            onClick={allAction}
          >
            {actionLabel}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col py-1">
        <FileTree
          files={files}
          staged={staged}
          selectedPath={selectedPath}
          selectedStaged={selectedStaged}
          pending={pending}
          onSelect={onSelect}
          onStage={onStage}
          onUnstage={onUnstage}
        />
      </div>
    </section>
  );
}
