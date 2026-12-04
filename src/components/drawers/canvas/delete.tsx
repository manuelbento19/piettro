import { useState, type ReactNode } from "react";
import { Bot, StickyNote, Trash2 } from "lucide-react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_HEX,
} from "@/constants/workspace";
import { getProviderName } from "@/lib/agents";
import { noteColorHex } from "@/lib/notes";
import { useAgentsStore } from "@/stores/agents";
import type { CanvasNodeData, CanvasNodeKind } from "@/types/canvas";

type NodeTarget = {
  type: CanvasNodeKind;
  data: CanvasNodeData;
};

type Props = {
  node: NodeTarget;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfirm: () => void;
  children?: ReactNode;
};

export function DeleteNodeDialog({
  node,
  open: openProp,
  onOpenChange,
  onConfirm,
  children,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state } = useAgentsStore();

  const isNote = node.type === "note";
  const isAgent = node.type === "agent" || (!isNote && Boolean(node.data.provider));
  const label = isNote ? "note" : isAgent ? "agent" : "terminal";
  const title = node.data.title?.trim() || (isNote ? "Note" : isAgent ? "Agent" : "Terminal");
  const hex = isNote
    ? noteColorHex(node.data.color)
    : WORKSPACE_COLOR_HEX[node.data.accent ?? DEFAULT_WORKSPACE_COLOR];
  const providerName =
    isAgent && node.data.provider ? getProviderName(state.providers, node.data.provider) : null;
  const subtitle = isNote ? "Canvas note" : isAgent ? (providerName ?? "Agent") : "Shell";

  const glyph = isNote ? (
    <StickyNote className="size-5" />
  ) : isAgent && node.data.provider ? (
    <AgentIcon provider={node.data.provider} className="size-5" />
  ) : isAgent ? (
    <Bot className="size-5" />
  ) : (
    <WorkspaceGlyph icon={node.data.icon ?? DEFAULT_WORKSPACE_ICON} className="size-5" />
  );

  const handleConfirm = () => {
    setOpen(false);
    onConfirm();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(DRAWER_DIALOG_CONTENT, "sm:max-w-[460px]")}
      >
        <DrawerDialogHeader
          eyebrow="Canvas"
          title={`Delete ${label}?`}
          description={`Permanently remove this ${label} from the canvas.`}
          icon={<Trash2 className="size-5" />}
          destructive
        />

        <div className="px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border"
              style={{
                color: hex,
                backgroundColor: `${hex}1f`,
                borderColor: `${hex}4d`,
              }}
            >
              {glyph}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{title}</p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">{subtitle}</p>
            </div>
          </div>
          <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
            {isNote
              ? "This note and its content will be permanently removed. This action cannot be undone."
              : `This ${label} will be removed from the canvas and any running session will be stopped. This action cannot be undone.`}
          </p>
        </div>

        <DrawerDialogFooter>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} className="h-8 px-4">
            <Trash2 />
            Delete {label}
          </Button>
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
