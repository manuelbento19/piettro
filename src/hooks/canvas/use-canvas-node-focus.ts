import { useEffect, useRef } from "react";
import { useReactFlow } from "@xyflow/react";
import { useSearchParams } from "react-router-dom";

import type { CanvasSnapshot } from "@/types/canvas";

export function useCanvasNodeFocus(
  updateNodes: (updater: (nodes: CanvasSnapshot["nodes"]) => CanvasSnapshot["nodes"]) => void,
  updateEdges: (updater: (edges: CanvasSnapshot["edges"]) => CanvasSnapshot["edges"]) => void,
) {
  const { fitView, getNodes } = useReactFlow();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedNode = useRef(false);

  useEffect(() => {
    if (focusedNode.current) return;
    const nodeId = searchParams.get("node");
    if (!nodeId) return;
    focusedNode.current = true;

    const node = getNodes().find((candidate) => candidate.id === nodeId);
    if (node) {
      updateNodes((current) => current.map((item) => ({ ...item, selected: item.id === nodeId })));
      updateEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
      void fitView({ nodes: [{ id: nodeId }], duration: 300, padding: 0.5 });
    }

    const next = new URLSearchParams(searchParams);
    next.delete("node");
    setSearchParams(next, { replace: true });
  }, [fitView, getNodes, searchParams, setSearchParams, updateEdges, updateNodes]);
}
