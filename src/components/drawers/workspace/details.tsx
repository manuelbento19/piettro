import { useState, type ReactNode } from "react";
import { Clock3, Folder, Monitor, Pencil, Trash2 } from "lucide-react";
import { cn } from "cn";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { getWorkspaceColorHex } from "@/lib/workspace";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  active?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  children?: ReactNode;
};

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function formatDate(value: string | null) {
  if (!value) return "Never";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : DATE_FORMATTER.format(date);
}

export function WorkspaceDetailsDialog({
  workspace,
  active = false,
  open: openProp,
  onOpenChange,
  onEdit,
  onDelete,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const hex = getWorkspaceColorHex(workspace);
  const zoom = Math.round((workspace.viewportZoom || 1) * 100);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[560px]")}
      >
        <DrawerDialogHeader
          eyebrow="Workspaces"
          title={workspace.name}
          description="Workspace details and canvas settings."
          icon={
            <WorkspaceGlyph icon={workspace.icon ?? DEFAULT_WORKSPACE_ICON} className="size-5" />
          }
          iconColor={hex}
        />

        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border"
              style={{ color: hex, backgroundColor: `${hex}1f`, borderColor: `${hex}4d` }}
            >
              <WorkspaceGlyph icon={workspace.icon ?? DEFAULT_WORKSPACE_ICON} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{workspace.name}</p>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: hex }} />
                <span className="truncate">Workspace</span>
                <span className="text-border">·</span>
                <span className="truncate font-mono text-[10px]">{workspace.id.slice(0, 8)}</span>
              </p>
            </div>
            {active ? (
              <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] text-primary uppercase">
                active
              </span>
            ) : null}
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Folder className="size-3.5" style={{ color: hex }} />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Project folder
              </p>
            </div>
            <p className="mt-2 break-all font-mono text-[11px] leading-relaxed text-foreground">
              {workspace.projectPath}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Clock3 className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Timeline
              </p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <DetailMeta label="Created" value={formatDate(workspace.createdAt)} />
              <DetailMeta label="Last updated" value={formatDate(workspace.updatedAt)} />
              <DetailMeta label="Last opened" value={formatDate(workspace.lastOpenedAt)} />
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Monitor className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Canvas
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <DetailMeta label="Zoom" value={`${zoom}%`} />
              <DetailMeta
                label="Offset"
                value={`${Math.round(workspace.viewportX)}, ${Math.round(workspace.viewportY)}`}
              />
            </div>
          </div>
        </div>

        <DrawerDialogFooter>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 />
              Delete
            </Button>
          ) : null}
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Close
            </Button>
          </DialogClose>
          {onEdit ? (
            <Button type="button" className="h-8 px-4" onClick={onEdit}>
              <Pencil />
              Edit workspace
            </Button>
          ) : null}
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-[11px] text-foreground">{value}</p>
    </div>
  );
}
