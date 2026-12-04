import { useState, type ReactNode } from "react";
import { StickyNote } from "lucide-react";

import { NodeGlyph } from "@/components/canvas/partials/node-glyph";
import { ConfirmDeleteDialog } from "@/components/drawers/confirm-delete";
import { getProviderName } from "@/lib/agents";
import { nodeAccentHex } from "@/lib/canvas";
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
  const hex = isNote ? noteColorHex(node.data.color) : nodeAccentHex(node.data);
  const providerName =
    isAgent && node.data.provider ? getProviderName(state.providers, node.data.provider) : null;
  const subtitle = isNote ? "Canvas note" : isAgent ? (providerName ?? "Agent") : "Shell";

  const glyph = isNote ? (
    <StickyNote className="size-5" />
  ) : (
    <NodeGlyph
      provider={node.data.provider}
      kind={isAgent ? "agent" : "terminal"}
      icon={node.data.icon}
      className="size-5"
    />
  );

  const handleConfirm = () => {
    setOpen(false);
    onConfirm();
  };

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={setOpen}
      eyebrow="Canvas"
      title={`Delete ${label}?`}
      description={`Permanently remove this ${label} from the canvas.`}
      entityIcon={glyph}
      entityIconStyle={{
        color: hex,
        backgroundColor: `${hex}1f`,
        borderColor: `${hex}4d`,
      }}
      name={title}
      subtitle={subtitle}
      warning={
        <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
          {isNote
            ? "This note and its content will be permanently removed. This action cannot be undone."
            : `This ${label} will be removed from the canvas and any running session will be stopped. This action cannot be undone.`}
        </p>
      }
      confirmLabel={`Delete ${label}`}
      onConfirm={handleConfirm}
    >
      {children}
    </ConfirmDeleteDialog>
  );
}
