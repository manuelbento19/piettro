import { NOTE_COLOR_CLASSES, NOTE_COLOR_HEX, NOTE_COLORS } from "@/constants/canvas";
import type { CanvasNodeData, CanvasSnapshot } from "@/types/canvas";

export type CanvasNote = CanvasSnapshot["nodes"][number] & { type: "note" };

export function getNotes(snapshot: CanvasSnapshot): CanvasNote[] {
  return snapshot.nodes.filter((node): node is CanvasNote => node.type === "note");
}

export function getNote(snapshot: CanvasSnapshot, id: string): CanvasNote | null {
  return getNotes(snapshot).find((note) => note.id === id) ?? null;
}

export function noteTitle(note: CanvasNote): string {
  return note.data.title?.trim() || "Untitled note";
}

export function noteContent(data: CanvasNodeData): string {
  return data.content ?? data.text ?? "";
}

export function notePreview(note: CanvasNote, max = 160): string {
  return noteContent(note.data).replace(/\n+/g, " ").trim().slice(0, max);
}

export function resolveNoteColor(color: string | undefined): (typeof NOTE_COLORS)[number] {
  return NOTE_COLORS.find((candidate) => candidate === color) ?? "slate";
}

export function noteColorClass(color: string | undefined): string {
  return NOTE_COLOR_CLASSES[resolveNoteColor(color)];
}

export function noteColorHex(color: string | undefined): string {
  return NOTE_COLOR_HEX[resolveNoteColor(color)];
}
