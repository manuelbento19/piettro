import { Download, Ellipsis, Info, Pencil, Trash2, type LucideIcon } from "lucide-react";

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
  const actions: Array<{
    label: string;
    icon: LucideIcon;
    onSelect: () => void;
    destructive?: boolean;
  }> = [
    ...(onExport ? [{ label: exportLabel, icon: Download, onSelect: onExport }] : []),
    { label: "Details", icon: Info, onSelect: onDetails },
    { label: editLabel, icon: Pencil, onSelect: onEdit },
    { label: deleteLabel, icon: Trash2, onSelect: onDelete, destructive: true },
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuAction showOnHover title="Actions" aria-label="Actions">
            <Ellipsis />
          </SidebarMenuAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" className={widthClassName}>
          {actions.map(({ label, icon: Icon, onSelect, destructive }) => (
            <DropdownMenuItem
              key={label}
              variant={destructive ? "destructive" : "default"}
              onSelect={onSelect}
            >
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <ContextMenuContent className={widthClassName}>
        {actions.map(({ label, icon: Icon, onSelect, destructive }) => (
          <ContextMenuItem
            key={label}
            variant={destructive ? "destructive" : "default"}
            onSelect={onSelect}
          >
            <Icon />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </>
  );
}
