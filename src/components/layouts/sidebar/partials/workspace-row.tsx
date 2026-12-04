import { Ellipsis, Pencil, Trash2 } from "lucide-react";

import { useWorkspaces } from "@/hooks/use-workspaces";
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
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  active: boolean;
};

export function WorkspaceRow({ workspace, active }: Props) {
  const { select } = useWorkspaces();
  const Icon = getWorkspaceIcon(workspace);
  const hex = getWorkspaceColorHex(workspace);

  return (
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
