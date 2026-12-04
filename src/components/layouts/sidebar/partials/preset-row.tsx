import { Ellipsis, Pencil, Trash2 } from "lucide-react";

import { DeletePresetDialog } from "@/components/drawers/preset/delete";
import { EditPresetDialog } from "@/components/drawers/preset/edit";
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
import { AgentIcon } from "@/components/agents/agent-icon";
import type { AgentPreset } from "@/types/agent";

type Props = {
  preset: AgentPreset;
};

export function PresetRow({ preset }: Props) {
  return (
    <ContextMenu>
      <SidebarMenuItem>
        <ContextMenuTrigger asChild>
          <SidebarMenuButton
            tooltip={preset.name}
            className="text-sidebar-foreground/75 hover:text-sidebar-foreground"
          >
            <AgentIcon provider={preset.provider} />
            <span className="min-w-0 flex-1">{preset.name}</span>
          </SidebarMenuButton>
        </ContextMenuTrigger>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuAction showOnHover title="Actions" aria-label="Preset actions">
              <Ellipsis />
            </SidebarMenuAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" className="w-40">
            <EditPresetDialog preset={preset}>
              <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                <Pencil />
                Edit
              </DropdownMenuItem>
            </EditPresetDialog>
            <DeletePresetDialog preset={preset}>
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </DeletePresetDialog>
          </DropdownMenuContent>
        </DropdownMenu>

        <ContextMenuContent className="w-40">
          <EditPresetDialog preset={preset}>
            <ContextMenuItem onSelect={(e) => e.preventDefault()}>
              <Pencil />
              Edit
            </ContextMenuItem>
          </EditPresetDialog>
          <DeletePresetDialog preset={preset}>
            <ContextMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
              <Trash2 />
              Delete
            </ContextMenuItem>
          </DeletePresetDialog>
        </ContextMenuContent>
      </SidebarMenuItem>
    </ContextMenu>
  );
}
