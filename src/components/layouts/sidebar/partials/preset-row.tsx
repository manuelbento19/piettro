import { useState } from "react";
import { Ellipsis, Info, Pencil, Trash2 } from "lucide-react";

import { DeletePresetDialog } from "@/components/drawers/preset/delete";
import { PresetDetailsDialog } from "@/components/drawers/preset/details";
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <ContextMenu>
        <SidebarMenuItem>
          <ContextMenuTrigger asChild>
            <SidebarMenuButton
              tooltip={preset.name}
              className="text-sidebar-foreground/75 hover:text-sidebar-foreground"
              onClick={() => setDetailsOpen(true)}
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
              <DropdownMenuItem onSelect={() => setDetailsOpen(true)}>
                <Info />
                Details
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <Pencil />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ContextMenuContent className="w-40">
            <ContextMenuItem onSelect={() => setDetailsOpen(true)}>
              <Info />
              Details
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              Edit
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 />
              Delete
            </ContextMenuItem>
          </ContextMenuContent>
        </SidebarMenuItem>
      </ContextMenu>

      <PresetDetailsDialog
        preset={preset}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onEdit={() => {
          setDetailsOpen(false);
          setEditOpen(true);
        }}
        onDelete={() => {
          setDetailsOpen(false);
          setDeleteOpen(true);
        }}
      />
      <EditPresetDialog preset={preset} open={editOpen} onOpenChange={setEditOpen} />
      <DeletePresetDialog preset={preset} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  );
}
