import { useState, useTransition, type ReactNode } from "react";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { ConfirmDeleteDialog } from "@/components/drawers/confirm-delete";
import { DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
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
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={setOpen}
      eyebrow="Workspaces"
      title="Delete workspace?"
      description="Permanently remove this workspace and its canvas."
      entityIcon={
        <WorkspaceGlyph icon={workspace.icon ?? DEFAULT_WORKSPACE_ICON} className="size-[18px]" />
      }
      entityIconStyle={{ color: hex, backgroundColor: `${hex}1f`, borderColor: `${hex}4d` }}
      name={workspace.name}
      subtitle={workspace.projectPath}
      warning={
        <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
          This action cannot be undone. The workspace and its canvas will be permanently deleted.
        </p>
      }
      confirmLabel="Delete workspace"
      pendingLabel="Deleting…"
      pending={isPending}
      onConfirm={handleDelete}
    >
      {children}
    </ConfirmDeleteDialog>
  );
}
