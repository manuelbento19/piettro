import type { ReactNode } from "react";
import { Globe, StickyNote, Trash2 } from "lucide-react";

import { NodeGlyph } from "@/components/canvas/partials/node-glyph";
import { ConfirmDeleteDialog } from "@/components/drawers/confirm-delete";
import { useDialogState } from "@/hooks/ui/use-entity-dialog-state";
import { getProviderName } from "@/lib/agents";
import { canvasNodeKind, nodeAccentHex } from "@/lib/canvas";
import { noteColorHex } from "@/lib/notes";
import { useAgentsStore } from "@/stores/agents";
import type { CanvasNodeData, CanvasNodeKind } from "@/types/canvas";

type NodeTarget = {
  type: CanvasNodeKind;
  data: CanvasNodeData;
};

type Props = {
  node?: NodeTarget;
  nodes?: NodeTarget[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfirm: () => void;
  children?: ReactNode;
};

export function DeleteNodeDialog({
  node,
  nodes,
  open: openProp,
  onOpenChange,
  onConfirm,
  children,
}: Props) {
  const { open, setOpen } = useDialogState({ open: openProp, onOpenChange });
  const { state } = useAgentsStore();

  const targets = nodes && nodes.length > 0 ? nodes : node ? [node] : [];
  if (targets.length === 0) return null;

  const primary = targets[0];
  const kind = canvasNodeKind(primary);
  const isNote = kind === "note";
  const isAgent = kind === "agent";
  const isBrowser = kind === "browser";
  const label = kind;
  const title =
    primary.data.title?.trim() ||
    (isNote ? "Note" : isAgent ? "Agent" : isBrowser ? "Browser" : "Terminal");
  const hex = isNote ? noteColorHex(primary.data.color) : nodeAccentHex(primary.data);
  const providerName =
    isAgent && primary.data.provider
      ? getProviderName(state.providers, primary.data.provider)
      : null;
  const subtitle = isNote
    ? "Canvas note"
    : isAgent
      ? (providerName ?? "Agent")
      : isBrowser
        ? "Local preview"
        : "Shell";

  const count = targets.length;
  const many = count > 1;
  const kindCounts = { note: 0, agent: 0, terminal: 0, browser: 0 };
  for (const target of targets) {
    kindCounts[canvasNodeKind(target)] += 1;
  }
  const summary = (
    [
      [kindCounts.terminal, "terminal"],
      [kindCounts.agent, "agent"],
      [kindCounts.note, "note"],
      [kindCounts.browser, "browser"],
    ] as const
  )
    .filter(([total]) => total > 0)
    .map(([total, name]) => `${total} ${name}${total === 1 ? "" : "s"}`)
    .join(" · ");

  const glyph = many ? (
    <Trash2 className="size-5" />
  ) : isNote ? (
    <StickyNote className="size-5" />
  ) : isBrowser ? (
    <Globe className="size-5" />
  ) : (
    <NodeGlyph
      provider={primary.data.provider}
      kind={isAgent ? "agent" : "terminal"}
      icon={primary.data.icon}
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
      title={many ? `Delete ${count} nodes?` : `Delete ${label}?`}
      description={
        many
          ? `Permanently remove these ${count} nodes from the canvas.`
          : `Permanently remove this ${label} from the canvas.`
      }
      entityIcon={glyph}
      entityIconStyle={
        many
          ? undefined
          : {
              color: hex,
              backgroundColor: `${hex}1f`,
              borderColor: `${hex}4d`,
            }
      }
      name={many ? `${count} nodes` : title}
      subtitle={many ? summary : subtitle}
      warning={
        <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
          {many
            ? "These nodes, their content and connections will be permanently removed, and any running sessions will be stopped. This action cannot be undone."
            : isNote
              ? "This note and its content will be permanently removed. This action cannot be undone."
              : isBrowser
                ? "This browser preview will be removed from the canvas. This action cannot be undone."
                : `This ${label} will be removed from the canvas and any running session will be stopped. This action cannot be undone.`}
        </p>
      }
      confirmLabel={many ? `Delete ${count} nodes` : `Delete ${label}`}
      onConfirm={handleConfirm}
    >
      {children}
    </ConfirmDeleteDialog>
  );
}
