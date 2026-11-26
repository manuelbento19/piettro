import { DEFAULT_SIZES } from "@/constants/canvas";
import { nextGridPosition } from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import type { ControlCreateTerminalRequest } from "@/services/control";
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
