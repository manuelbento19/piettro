import { useState, type ReactNode } from "react";
import { Clock3, Pencil, ScrollText, Trash2 } from "lucide-react";
import { cn } from "cn";

import { DetailMeta } from "@/components/drawers/detail";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { formatDate, formatWordCount, wordCount } from "@/lib/format";
import { utf8ByteLength } from "@/lib/text";
import type { PromptEntry } from "@/types/agent";

type Props = {
  prompt: PromptEntry;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  children?: ReactNode;
};

export function PromptDetailsDialog({
  prompt,
  open: openProp,
  onOpenChange,
  onEdit,
  onDelete,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  const bytes = utf8ByteLength(prompt.content);
  const words = wordCount(prompt.content);
  const content = prompt.content.trim();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[560px]")}
      >
        <DrawerDialogHeader
          eyebrow="Prompts"
          title={prompt.name}
          description="Reusable instructions stored in the global vault."
          icon={<ScrollText className="size-5" />}
        />

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/70 text-muted-foreground">
              <ScrollText className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{prompt.name}</p>
              <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                {bytes} {bytes === 1 ? "byte" : "bytes"} · {formatWordCount(words)}
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-border/70 bg-card/60 px-2 py-0.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
              markdown
            </span>
          </div>

          <div className="flex min-h-0 flex-col rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Instructions
              </p>
              <span className="font-mono text-[9px] tabular-nums text-muted-foreground">
                {bytes} B
              </span>
            </div>
            <div
              className={cn(
                "mt-3 max-h-[260px] min-h-[88px] overflow-y-auto rounded-lg border border-border/60 bg-card/40 px-3 py-2.5",
                "font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words",
                content ? "text-foreground/80" : "text-muted-foreground",
              )}
            >
              {content || "No instructions yet."}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center gap-2">
              <Clock3 className="size-3.5 text-muted-foreground" />
              <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Timeline
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <DetailMeta label="Created" value={formatDate(prompt.createdAt)} />
              <DetailMeta label="Last updated" value={formatDate(prompt.updatedAt)} />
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
              Edit prompt
            </Button>
          ) : null}
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
