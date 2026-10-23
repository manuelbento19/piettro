import { useRef, useState } from "react";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";

import { selectWorkspace } from "@/actions/workspace";
import { DeleteWorkspaceDialog } from "@/components/drawers/workspace/delete";
import { EditWorkspaceDialog } from "@/components/drawers/workspace/edit";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuAction, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { getWorkspaceColorHex, getWorkspaceIcon } from "@/lib/workspace";
import { useWorkspacesStore } from "@/stores/workspaces";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  active: boolean;
};

/**
 * A workspace row: colored icon + name, an ellipsis menu and a right-click
 * context menu to edit or delete. The dialogs are controlled here because a
 * menu item unmounts its content when selected.
 */
export function WorkspaceRow({ workspace, active }: Props) {
  const { setState } = useWorkspacesStore();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const openedAction = useRef(false);

  const runAction = (action: () => void) => {
    openedAction.current = true;
    action();
  };

  const handleCloseAutoFocus = (event: Event) => {
    if (openedAction.current) {
      openedAction.current = false;
      event.preventDefault();
    }
  };

  const Icon = getWorkspaceIcon(workspace);
  const hex = getWorkspaceColorHex(workspace);

  return (
    <ContextMenu>
      <SidebarMenuItem>
        <ContextMenuTrigger asChild>
          <SidebarMenuButton
            isActive={active}
            tooltip={workspace.projectPath}
            onClick={() => selectWorkspace(setState, workspace.id)}
          >
            <span
              className="flex size-5 shrink-0 items-center justify-center rounded-md"
              style={{ backgroundColor: `${hex}22`, color: hex }}
            >
              {/* Static lucide lookup from the workspace theme, not a component factory. */}
              {/* eslint-disable-next-line react-hooks/static-components */}
              <Icon className="size-3" />
            </span>
            <span>{workspace.name}</span>
          </SidebarMenuButton>
        </ContextMenuTrigger>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuAction showOnHover title="Actions" aria-label="Workspace actions">
              <Ellipsis />
            </SidebarMenuAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="right"
            align="start"
            className="w-44"
            onCloseAutoFocus={handleCloseAutoFocus}
          >
            <DropdownMenuItem onSelect={() => runAction(() => setEditing(true))}>
              <Pencil />
              Edit workspace
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => runAction(() => setDeleting(true))}
            >
              <Trash2 />
              Delete workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <ContextMenuContent className="w-44" onCloseAutoFocus={handleCloseAutoFocus}>
          <ContextMenuItem onSelect={() => runAction(() => setEditing(true))}>
            <Pencil />
            Edit workspace
          </ContextMenuItem>
          <ContextMenuItem
            variant="destructive"
            onSelect={() => runAction(() => setDeleting(true))}
          >
            <Trash2 />
            Delete workspace
          </ContextMenuItem>
        </ContextMenuContent>

        <EditWorkspaceDialog workspace={workspace} open={editing} onOpenChange={setEditing} />
        <DeleteWorkspaceDialog workspace={workspace} open={deleting} onOpenChange={setDeleting} />
      </SidebarMenuItem>
    </ContextMenu>
  );
}
