import { DeleteWorkspaceDialog } from "@/components/drawers/workspace/delete";
import { WorkspaceDetailsDialog } from "@/components/drawers/workspace/details";
import { EditWorkspaceDialog } from "@/components/drawers/workspace/edit";
import { EntityActions } from "@/components/layouts/sidebar/partials/entity-actions";
import { useEntityDialogState } from "@/components/layouts/sidebar/partials/use-entity-dialog-state";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { getWorkspaceColorHex, getWorkspaceIcon } from "@/lib/workspace";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  active: boolean;
};

export function WorkspaceRow({ workspace, active }: Props) {
  const { select } = useWorkspaces();
  const {
    detailsOpen,
    setDetailsOpen,
    editOpen,
    setEditOpen,
    deleteOpen,
    setDeleteOpen,
    openEdit,
    openDelete,
  } = useEntityDialogState();
  const Icon = getWorkspaceIcon(workspace);
  const hex = getWorkspaceColorHex(workspace);

  return (
    <>
      <ContextMenu>
        <SidebarMenuItem>
          <ContextMenuTrigger asChild>
            <SidebarMenuButton
              isActive={active}
              tooltip={workspace.projectPath}
              onClick={() => void select(workspace.id)}
              className="text-sidebar-foreground/75 hover:text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-foreground data-[active=true]:font-medium"
            >
              <span
                className="flex size-5 shrink-0 items-center justify-center group-data-[collapsible=icon]:size-4"
                style={{ color: hex }}
              >
                {/* eslint-disable-next-line react-hooks/static-components */}
                <Icon className="size-3" />
              </span>
              <span>{workspace.name}</span>
            </SidebarMenuButton>
          </ContextMenuTrigger>

          <EntityActions
            onDetails={() => setDetailsOpen(true)}
            onEdit={() => setEditOpen(true)}
            onDelete={() => setDeleteOpen(true)}
            editLabel="Edit workspace"
            deleteLabel="Delete workspace"
            widthClassName="w-44"
          />
        </SidebarMenuItem>
      </ContextMenu>

      <WorkspaceDetailsDialog
        workspace={workspace}
        active={active}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onEdit={openEdit}
        onDelete={openDelete}
      />
      <EditWorkspaceDialog workspace={workspace} open={editOpen} onOpenChange={setEditOpen} />
      <DeleteWorkspaceDialog workspace={workspace} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  );
}
