import { DEFAULT_SIZES } from "@/constants/canvas";
import { nextGridPosition } from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import type { ControlCreateEdgeRequest, ControlCreateTerminalRequest } from "@/services/control";
import type { CanvasNodeData, CanvasSnapshot } from "@/types/canvas";

export function createControlNode(
  params: ControlCreateTerminalRequest["params"],
  snapshot: CanvasSnapshot,
): CanvasSnapshot["nodes"][number] {
  const provider = params.provider?.trim() || null;
  const kind = provider ? "agent" : "terminal";
  const data: CanvasNodeData = {
    title: params.name?.trim() || (provider ? "Agent" : "Terminal"),
    ...(provider ? { provider, autoStart: true } : {}),
  };
  const size = DEFAULT_SIZES[kind];

  return {
    id: generateRandomId(),
    type: kind,
    position: nextGridPosition(snapshot.nodes, { x: 320, y: 200 }),
    data,
    width: size.width,
    height: size.height,
  };
}

export function createControlEdge(
  params: ControlCreateEdgeRequest["params"],
  snapshot: CanvasSnapshot,
): CanvasSnapshot["edges"][number] | null {
  const source = params.source?.trim();
  const target = params.target?.trim();
  if (!source || !target || source === target) return null;

  const connectable = new Set(
    snapshot.nodes
      .filter((node) => node.type === "agent" || node.type === "terminal")
      .map((node) => node.id),
  );
  if (!connectable.has(source) || !connectable.has(target)) return null;
  if (snapshot.edges.some((edge) => edge.source === source && edge.target === target)) return null;

  const sourceHandle = params.sourceHandle?.trim() || undefined;
  const targetHandle = params.targetHandle?.trim() || undefined;
  return {
    id: generateRandomId(),
    source,
    target,
    ...(sourceHandle ? { sourceHandle } : {}),
    ...(targetHandle ? { targetHandle } : {}),
  };
}
