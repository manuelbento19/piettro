import { useState, useTransition, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { runAction } from "@/lib/run-action";
import { getWorkspaceColorHex } from "@/lib/workspace";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

export function DeleteWorkspaceDialog({
  workspace,
  open: openProp,
  onOpenChange,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [isPending, startTransition] = useTransition();
  const { remove } = useWorkspaces();
  const hex = getWorkspaceColorHex(workspace);

  const handleDelete = () => {
    startTransition(async () => {
      if (await runAction(() => remove(workspace.id), "Workspace deleted")) setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[460px]")}
      >
        <DrawerDialogHeader
          eyebrow="Workspaces"
          title="Delete workspace?"
          description="Permanently remove this workspace and its canvas."
          icon={<Trash2 className="size-5" />}
          destructive
        />

        <div className="px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border"
              style={{ color: hex, backgroundColor: `${hex}1f`, borderColor: `${hex}4d` }}
            >
              <WorkspaceGlyph
                icon={workspace.icon ?? DEFAULT_WORKSPACE_ICON}
                className="size-[18px]"
              />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{workspace.name}</p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                {workspace.projectPath}
              </p>
            </div>
          </div>
          <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
            This action cannot be undone. The workspace and its canvas will be permanently deleted.
          </p>
        </div>

        <DrawerDialogFooter>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Cancel
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
            className="h-8 px-4"
          >
            <Trash2 />
            {isPending ? "Deleting…" : "Delete workspace"}
          </Button>
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
