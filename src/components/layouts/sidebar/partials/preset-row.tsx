import { AgentIcon } from "@/components/agents/agent-icon";
import { DeletePresetDialog } from "@/components/drawers/preset/delete";
import { PresetDetailsDialog } from "@/components/drawers/preset/details";
import { EditPresetDialog } from "@/components/drawers/preset/edit";
import { EntityActions } from "@/components/layouts/sidebar/partials/entity-actions";
import { useEntityDialogState } from "@/components/layouts/sidebar/partials/use-entity-dialog-state";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import type { AgentPreset } from "@/types/agent";

type Props = {
  preset: AgentPreset;
};

export function PresetRow({ preset }: Props) {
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

          <EntityActions
            onDetails={() => setDetailsOpen(true)}
            onEdit={() => setEditOpen(true)}
            onDelete={() => setDeleteOpen(true)}
          />
        </SidebarMenuItem>
      </ContextMenu>

      <PresetDetailsDialog
        preset={preset}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onEdit={openEdit}
        onDelete={openDelete}
      />
      <EditPresetDialog preset={preset} open={editOpen} onOpenChange={setEditOpen} />
      <DeletePresetDialog preset={preset} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  );
}
