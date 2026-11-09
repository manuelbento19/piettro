import { invoke } from "@tauri-apps/api/core";

import type { CanvasEdge, CanvasNodeData, CanvasNodeKind, CanvasSnapshot } from "@/types/canvas";

type BackendNode = {
  id: string;
  kind: CanvasNodeKind;
  title?: string | null;
  positionX: number;
  positionY: number;
  width?: number | null;
  height?: number | null;
  zIndex?: number;
  data?: CanvasNodeData;
};

type BackendEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

type BackendCanvas = {
  nodes: BackendNode[];
  edges: BackendEdge[];
};

export class CanvasService {
  async load(workspaceId: string): Promise<CanvasSnapshot> {
    const canvas = await invoke<BackendCanvas>("canvas_load", { workspaceId });
    return {
      nodes: canvas.nodes.map((node) => ({
        id: node.id,
        type: node.kind,
        position: { x: node.positionX, y: node.positionY },
        data: node.data ?? {},
        width: node.width ?? undefined,
        height: node.height ?? undefined,
      })),
      edges: canvas.edges.map((edge) => ({
        id: edge.id,
        source: edge.sourceId,
        target: edge.targetId,
        sourceHandle: edge.sourceHandle ?? null,
        targetHandle: edge.targetHandle ?? null,
      })),
    };
  }

  save(workspaceId: string, snapshot: CanvasSnapshot): Promise<void> {
    const nodes = snapshot.nodes.map((node, zIndex) => ({
      id: node.id,
      kind: node.type,
      title: typeof node.data.title === "string" ? node.data.title : null,
      positionX: node.position.x,
      positionY: node.position.y,
      width: node.width ?? null,
      height: node.height ?? null,
      zIndex,
      data: node.data,
    }));
    const edges: BackendEdge[] = snapshot.edges.map((edge: CanvasEdge) => ({
      id: edge.id,
      sourceId: edge.source,
      targetId: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    }));

    return invoke("canvas_save", { workspaceId, nodes, edges });
  }
}

export const canvasService = new CanvasService();
