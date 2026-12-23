import { useCallback } from "react";
import { useReactFlow, type Edge, type EdgeChangeset, type NodeChangeset } from "@xyflow/react";

import { DEFAULT_SIZES } from "@/constants/canvas";
import { capture } from "@/lib/analytics";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import {
  DEFAULT_SPAWN_CENTER,
  nextGridPosition,
  removeCanvasNode,
  toCanvasEdge,
  toCanvasNode,
  toFlowEdge,
  toFlowNode,
} from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import * as terminalService from "@/services/terminal";
import type { CanvasNodeData, CanvasNodeKind, CanvasSnapshot, FlowNode } from "@/types/canvas";

export function useCanvasMutations(
  updateSnapshot: (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => void,
) {
  const { getNodes } = useReactFlow();

  const updateNodes = useCallback(
    (update: (nodes: FlowNode[]) => FlowNode[]) => {
      updateSnapshot((current) => ({
        ...current,
        nodes: update(current.nodes.map(toFlowNode)).map(toCanvasNode),
      }));
    },
    [updateSnapshot],
  );

  const updateEdges = useCallback(
    (update: (edges: Edge[]) => Edge[]) => {
      updateSnapshot((current) => ({
        ...current,
        edges: update(current.edges.map(toFlowEdge)).map(toCanvasEdge),
      }));
    },
    [updateSnapshot],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<FlowNode>) => {
      updateNodes((current) => changes.applyTo(current));
    },
    [updateNodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      updateEdges((current) => changes.applyTo(current));
    },
    [updateEdges],
  );

  const clearSelection = useCallback(() => {
    updateNodes((current) => current.map((node) => ({ ...node, selected: false })));
    updateEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
  }, [updateEdges, updateNodes]);

  const selectAll = useCallback(() => {
    updateNodes((current) => current.map((node) => ({ ...node, selected: true })));
    updateEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
  }, [updateEdges, updateNodes]);

  const cloneNodes = useCallback(
    (source: FlowNode[]) => {
      updateNodes((current) => [
        ...current,
        ...source.map((node) => ({
          ...node,
          id: generateRandomId(),
          position: { x: node.position.x + 40, y: node.position.y + 40 },
          selected: false,
          type: node.type as CanvasNodeKind,
        })),
      ]);
    },
    [updateNodes],
  );

  const add = useCallback(
    (kind: CanvasNodeKind, at?: { x: number; y: number }, data?: CanvasNodeData) => {
      const position = at ?? nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
      const id = generateRandomId();
      const nodeData: CanvasNodeData =
        data ??
        (kind === "note"
          ? { title: "", content: "", color: "slate" }
          : kind === "browser"
            ? { title: "Browser", url: "" }
            : { title: kind === "agent" ? "Agent" : "Terminal" });
      const node: FlowNode = {
        id,
        type: kind,
        position,
        data: nodeData,
        width: DEFAULT_SIZES[kind].width,
        height: DEFAULT_SIZES[kind].height,
      };
      updateNodes((current) => [...current, node]);
      capture(ANALYTICS_EVENTS.canvasNodeAdded, { kind });
    },
    [getNodes, updateNodes],
  );

  const duplicate = useCallback(
    (id: string) => {
      const node = getNodes().find((candidate) => candidate.id === id) as FlowNode | undefined;
      if (node) cloneNodes([node]);
    },
    [cloneNodes, getNodes],
  );

  const remove = useCallback(
    (ids: string | string[]) => {
      const nodeIds = typeof ids === "string" ? [ids] : ids;
      void terminalService.killByNodes(nodeIds);
      updateSnapshot((current) => removeCanvasNode(current, nodeIds));
    },
    [updateSnapshot],
  );

  return {
    updateNodes,
    updateEdges,
    onNodesChange,
    onEdgesChange,
    clearSelection,
    selectAll,
    cloneNodes,
    add,
    duplicate,
    remove,
  };
}
