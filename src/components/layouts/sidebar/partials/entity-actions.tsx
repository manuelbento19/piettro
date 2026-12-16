import { Download, Ellipsis, Info, Pencil, Trash2 } from "lucide-react";

import { ContextMenuContent, ContextMenuItem } from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuAction } from "@/components/ui/sidebar";

type EntityActionsProps = {
  onDetails: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onExport?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  exportLabel?: string;
  widthClassName?: string;
};

export function EntityActions({
  onDetails,
  onEdit,
  onDelete,
  onExport,
  editLabel = "Edit",
  deleteLabel = "Delete",
  exportLabel = "Export",
  widthClassName = "w-40",
}: EntityActionsProps) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuAction showOnHover title="Actions" aria-label="Actions">
            <Ellipsis />
          </SidebarMenuAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" className={widthClassName}>
          {onExport ? (
            <DropdownMenuItem onSelect={onExport}>
              <Download />
              {exportLabel}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={onDetails}>
            <Info />
            Details
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil />
            {editLabel}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 />
            {deleteLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ContextMenuContent className={widthClassName}>
        {onExport ? (
          <ContextMenuItem onSelect={onExport}>
            <Download />
            {exportLabel}
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem onSelect={onDetails}>
          <Info />
          Details
        </ContextMenuItem>
        <ContextMenuItem onSelect={onEdit}>
          <Pencil />
          {editLabel}
        </ContextMenuItem>
        <ContextMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          {deleteLabel}
        </ContextMenuItem>
      </ContextMenuContent>
    </>
  );
}
