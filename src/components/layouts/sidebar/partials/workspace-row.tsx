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

export function WorkspaceRow({ workspace, active }: Props) {
  const { setState } = useWorkspacesStore();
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
          <DropdownMenuContent side="right" align="start" className="w-44">
            <EditWorkspaceDialog workspace={workspace}>
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                }}
              >
                <Pencil />
                Edit workspace
              </DropdownMenuItem>
            </EditWorkspaceDialog>
            <DeleteWorkspaceDialog workspace={workspace}>
              <DropdownMenuItem
                variant="destructive"
                onSelect={(e) => {
                  e.preventDefault();
                }}
              >
                <Trash2 />
                Delete workspace
              </DropdownMenuItem>
            </DeleteWorkspaceDialog>
          </DropdownMenuContent>
        </DropdownMenu>

        <ContextMenuContent className="w-44">
          <EditWorkspaceDialog workspace={workspace}>
            <ContextMenuItem onSelect={(e) => e.preventDefault()}>
              <Pencil />
              Edit workspace
            </ContextMenuItem>
          </EditWorkspaceDialog>
          <DeleteWorkspaceDialog workspace={workspace}>
            <ContextMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
              <Trash2 />
              Delete workspace
            </ContextMenuItem>
          </DeleteWorkspaceDialog>
        </ContextMenuContent>
      </SidebarMenuItem>
    </ContextMenu>
  );
}
