import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export const DRAWER_DIALOG_CONTENT =
  "flex max-h-[calc(100vh-2rem)] w-full flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-popover p-0 text-popover-foreground shadow-[0_40px_100px_-40px_rgba(0,0,0,0.75)] ring-0 sm:max-w-[700px]";

type HeaderProps = {
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  iconColor?: string;
  destructive?: boolean;
};

export function DrawerDialogHeader({
  eyebrow,
  title,
  description,
  icon,
  iconColor,
  destructive = false,
}: HeaderProps) {
  return (
    <div className="flex shrink-0 items-start gap-3.5 border-b border-border/70 px-6 py-5">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl border",
          destructive
            ? "border-destructive/25 bg-destructive/10 text-destructive"
            : "border-border/70 bg-muted/50",
        )}
        style={!destructive && iconColor ? { color: iconColor } : undefined}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <span className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          {eyebrow}
        </span>
        <DialogTitle className="mt-1 text-[17px] font-semibold tracking-tight">{title}</DialogTitle>
        <DialogDescription className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
          {description}
        </DialogDescription>
      </div>
      <DialogClose asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="-mt-1 -mr-2 text-muted-foreground hover:text-foreground"
        >
          <X />
          <span className="sr-only">Close</span>
        </Button>
      </DialogClose>
    </div>
  );
}

export function DrawerDialogFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2 border-t border-border/70 bg-muted/20 px-6 py-3.5",
        className,
      )}
    >
      {children}
    </div>
  );
}
