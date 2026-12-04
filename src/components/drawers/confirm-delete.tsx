import type { CSSProperties, ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";

import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";

type Props = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  icon?: ReactNode;
  entityIcon: ReactNode;
  entityIconClassName?: string;
  entityIconStyle?: CSSProperties;
  name: string;
  subtitle: string;
  warning: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
};

export function ConfirmDeleteDialog({
  open: openProp,
  onOpenChange,
  children,
  eyebrow,
  title,
  description,
  icon,
  entityIcon,
  entityIconClassName,
  entityIconStyle,
  name,
  subtitle,
  warning,
  confirmLabel,
  pendingLabel,
  pending = false,
  onConfirm,
}: Props) {
  return (
    <Dialog open={openProp} onOpenChange={onOpenChange}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[460px]")}
      >
        <DrawerDialogHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          icon={icon ?? <Trash2 className="size-5" />}
          destructive
        />

        <div className="px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-card/70 text-muted-foreground",
                entityIconClassName,
              )}
              style={entityIconStyle}
            >
              {entityIcon}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{name}</p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">{subtitle}</p>
            </div>
          </div>
          {warning}
        </div>

        <DrawerDialogFooter>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={onConfirm} disabled={pending} className="h-8 px-4">
            <Trash2 />
            {pending ? (pendingLabel ?? "Deleting…") : confirmLabel}
          </Button>
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
