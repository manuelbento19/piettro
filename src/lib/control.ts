import { DEFAULT_SIZES, NOTE_COLORS } from "@/constants/canvas";
import { DEFAULT_SPAWN_CENTER, getSpawnCenter, nextGridPosition } from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import type {
  ControlCreateEdgeRequest,
  ControlCreateTerminalRequest,
  ControlNoteOperation,
  ControlNoteParams,
} from "@/services/control";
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
    position: nextGridPosition(snapshot.nodes, getSpawnCenter() ?? DEFAULT_SPAWN_CENTER),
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

interface ControlNoteOutcome {
  snapshot: CanvasSnapshot;
  result: unknown;
  changed: boolean;
  error?: string;
}

interface ControlNote {
  id: string;
  title: string | null;
  content: string;
}

function projectNote(node: CanvasSnapshot["nodes"][number]): ControlNote {
  return {
    id: node.id,
    title: typeof node.data.title === "string" ? node.data.title : null,
    content: typeof node.data.content === "string" ? node.data.content : "",
  };
}

export function applyControlNote(
  operation: ControlNoteOperation,
  params: ControlNoteParams,
  snapshot: CanvasSnapshot,
): ControlNoteOutcome {
  if (operation === "list") {
    return {
      snapshot,
      result: snapshot.nodes.filter((node) => node.type === "note").map(projectNote),
      changed: false,
    };
  }

  if (operation === "get") {
    const note = snapshot.nodes.find((node) => node.type === "note" && node.id === params.id);
    if (!note) return { snapshot, result: null, changed: false, error: "note not found" };
    return { snapshot, result: projectNote(note), changed: false };
  }

  if (operation === "set") {
    const notes = snapshot.nodes.map((node) => {
      if (node.type !== "note" || node.id !== params.id) return node;
      return {
        ...node,
        data: {
          ...node.data,
          content: params.content ?? "",
        },
      };
    });
    const note = notes.find((node) => node.type === "note" && node.id === params.id);
    if (!note) return { snapshot, result: null, changed: false, error: "note not found" };
    return { snapshot: { ...snapshot, nodes: notes }, result: projectNote(note), changed: true };
  }

  const color = NOTE_COLORS.includes(params.color as (typeof NOTE_COLORS)[number])
    ? (params.color as (typeof NOTE_COLORS)[number])
    : "slate";
  const data: CanvasNodeData = {
    title: params.title?.trim() || "Note",
    content: params.content ?? "",
    color,
  };
  const size = DEFAULT_SIZES.note;
  const note: CanvasSnapshot["nodes"][number] = {
    id: generateRandomId(),
    type: "note",
    position: nextGridPosition(snapshot.nodes, DEFAULT_SPAWN_CENTER),
    data,
    width: size.width,
    height: size.height,
  };
  return {
    snapshot: { ...snapshot, nodes: [...snapshot.nodes, note] },
    result: projectNote(note),
    changed: true,
  };
}
