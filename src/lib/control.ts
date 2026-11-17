import { DEFAULT_SIZES } from "@/constants/canvas";
import { WORKSPACE_COLOR_CHOICES, WORKSPACE_ICON_CHOICES } from "@/constants/workspace";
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
  const icon = WORKSPACE_ICON_CHOICES.find((choice) => choice === params.icon);
  const accent = WORKSPACE_COLOR_CHOICES.find((choice) => choice === params.accent);
  const data: CanvasNodeData = {
    title: params.name?.trim() || (provider ? "Agent" : "Terminal"),
    ...(provider ? { provider } : {}),
    ...(params.model ? { model: params.model } : {}),
    ...(params.agent ? { agent: params.agent } : {}),
    ...(params.roleName ? { roleName: params.roleName } : {}),
    ...(params.roleText ? { roleText: params.roleText } : {}),
    ...(icon ? { icon } : {}),
    ...(accent ? { accent } : {}),
    ...(provider ? { autoStart: true } : {}),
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
