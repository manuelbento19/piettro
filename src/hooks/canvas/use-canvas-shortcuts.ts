import { useReactFlow } from "@xyflow/react";

import { useKeyboardShortcut } from "@/hooks/ui/use-keyboard";
import type { CanvasArmKind, FlowNode } from "@/types/canvas";

type ArmKind = CanvasArmKind | null;

export function useCanvasShortcuts({
  selectAll,
  cloneNodes,
  clearSelection,
  maximizedRef,
  restoreView,
  armedKind,
  setArmedKind,
  setDeleteNodeIds,
}: {
  selectAll: () => void;
  cloneNodes: (nodes: FlowNode[]) => void;
  clearSelection: () => void;
  maximizedRef: { readonly current: unknown };
  restoreView: () => void;
  armedKind: ArmKind;
  setArmedKind: (kind: ArmKind) => void;
  setDeleteNodeIds: (ids: string[]) => void;
}) {
  const { getNodes } = useReactFlow();

  useKeyboardShortcut(
    [
      { meta: true, key: "a" },
      { ctrl: true, key: "a" },
    ],
    () => selectAll(),
    true,
    { ignoreEditable: true },
  );

  useKeyboardShortcut(
    [
      { meta: true, key: "d" },
      { ctrl: true, key: "d" },
    ],
    () => {
      const selected = getNodes().filter((node) => node.selected) as FlowNode[];
      if (selected.length === 0) return;
      cloneNodes(selected);
    },
    true,
    { ignoreEditable: true },
  );

  useKeyboardShortcut(
    { key: "Escape" },
    () => {
      if (maximizedRef.current) {
        restoreView();
        return;
      }
      if (armedKind) {
        setArmedKind(null);
        return;
      }
      clearSelection();
    },
    true,
    { ignoreEditable: true },
  );

  useKeyboardShortcut(
    [{ key: "Delete" }, { key: "Backspace" }],
    () => {
      const selected = getNodes().filter((node) => node.selected);
      if (selected.length > 0) setDeleteNodeIds(selected.map((node) => node.id));
    },
    true,
    { ignoreEditable: true },
  );
}
