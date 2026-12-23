import {
  ArrowLeftRight,
  Globe,
  MousePointer2,
  Plus,
  SquareTerminal,
  StickyNote,
  Trash2,
} from "lucide-react";

import { ContextMenuContent, ContextMenuItem } from "@/components/ui/context-menu";

type Props = {
  edgeId: string | null;
  nodeId: string | null;
  onReverseEdge: (edgeId: string) => void;
  onRemoveEdge: (edgeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onAddNote: () => void;
  onAddTerminal: () => void;
  onAddBrowser: () => void;
  onSelectAll: () => void;
};

export function CanvasContextMenu({
  edgeId,
  nodeId,
  onReverseEdge,
  onRemoveEdge,
  onDuplicateNode,
  onDeleteNode,
  onAddNote,
  onAddTerminal,
  onAddBrowser,
  onSelectAll,
}: Props) {
  return (
    <ContextMenuContent>
      {edgeId ? (
        <>
          <ContextMenuItem onSelect={() => onReverseEdge(edgeId)}>
            <ArrowLeftRight /> Reverse
          </ContextMenuItem>
          <ContextMenuItem variant="destructive" onSelect={() => onRemoveEdge(edgeId)}>
            <Trash2 /> Delete edge
          </ContextMenuItem>
        </>
      ) : nodeId ? (
        <>
          <ContextMenuItem onSelect={() => onDuplicateNode(nodeId)}>
            <Plus /> Duplicate
          </ContextMenuItem>
          <ContextMenuItem variant="destructive" onSelect={() => onDeleteNode(nodeId)}>
            <Trash2 /> Delete
          </ContextMenuItem>
        </>
      ) : (
        <>
          <ContextMenuItem onSelect={onAddNote}>
            <StickyNote /> Add Note
          </ContextMenuItem>
          <ContextMenuItem onSelect={onAddTerminal}>
            <SquareTerminal /> Add Terminal
          </ContextMenuItem>
          <ContextMenuItem onSelect={onAddBrowser}>
            <Globe /> Add Browser
          </ContextMenuItem>
          <ContextMenuItem onSelect={onSelectAll}>
            <MousePointer2 /> Select all
          </ContextMenuItem>
        </>
      )}
    </ContextMenuContent>
  );
}
