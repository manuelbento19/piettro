import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useReactFlow, type Viewport } from "@xyflow/react";

import type { CanvasSnapshot, FlowNode } from "@/types/canvas";

type Maximized = { id: string; viewport: Viewport };

export function useNodeMaximize(
  snapshotNodes: CanvasSnapshot["nodes"],
  clearSelection: () => void,
) {
  const { fitView, getNodes, getViewport, setViewport } = useReactFlow();
  const [maximized, setMaximized] = useState<Maximized | null>(null);
  const maximizedRef = useRef<Maximized | null>(null);

  useEffect(() => {
    maximizedRef.current = maximized;
  }, [maximized]);

  const restoreView = useCallback(() => {
    const current = maximizedRef.current;
    if (!current) return;
    maximizedRef.current = null;
    setMaximized(null);
    void setViewport(current.viewport, { duration: 250 });
  }, [setViewport]);

  const onNodeDoubleClick = useCallback(
    (event: ReactMouseEvent, node: FlowNode) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".node-drag-handle")) return;
      if (target.closest("button, a, input, textarea, select, [role='menuitem'], .nodrag")) return;
      event.preventDefault();
      if (maximizedRef.current) {
        restoreView();
        return;
      }
      const next = { id: node.id, viewport: getViewport() };
      clearSelection();
      maximizedRef.current = next;
      setMaximized(next);
    },
    [clearSelection, getViewport, restoreView],
  );

  useEffect(() => {
    if (!maximized) return;
    const node = getNodes().find((candidate) => candidate.id === maximized.id);
    if (!node) {
      restoreView();
      return;
    }
    void fitView({ nodes: [{ id: maximized.id }], padding: { x: "7%", y: "11%" }, duration: 250 });
  }, [fitView, getNodes, maximized, restoreView]);

  useEffect(() => {
    if (!maximized) return;
    if (snapshotNodes.some((node) => node.id === maximized.id)) return;
    restoreView();
  }, [maximized, restoreView, snapshotNodes]);

  return { maximized, maximizedRef, restoreView, onNodeDoubleClick };
}
