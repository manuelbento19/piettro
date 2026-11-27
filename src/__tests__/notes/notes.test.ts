import { getNote, getNotes, notePreview, noteTitle } from "@/lib/notes";
import type { CanvasSnapshot } from "@/types/canvas";
import { describe, expect, it } from "vitest";

const snapshot: CanvasSnapshot = {
  nodes: [
    {
      id: "note-1",
      type: "note",
      position: { x: 0, y: 0 },
      data: { title: "Plan", content: "First line\nSecond line" },
    },
    {
      id: "terminal-1",
      type: "terminal",
      position: { x: 100, y: 0 },
      data: { title: "Shell" },
    },
    {
      id: "note-2",
      type: "note",
      position: { x: 0, y: 100 },
      data: { title: "   " },
    },
  ],
  edges: [],
};

describe("notes", () => {
  it("filters only note nodes", () => {
    expect(getNotes(snapshot).map((note) => note.id)).toEqual(["note-1", "note-2"]);
  });

  it("falls back to a default title", () => {
    const notes = getNotes(snapshot);
    expect(noteTitle(notes[0])).toBe("Plan");
    expect(noteTitle(notes[1])).toBe("Untitled note");
  });

  it("collapses newlines and truncates the preview", () => {
    const [note] = getNotes(snapshot);
    expect(notePreview(note, 10)).toBe("First line");
    expect(notePreview(note)).toBe("First line Second line");
  });

  it("finds a note by id", () => {
    expect(getNote(snapshot, "note-1")?.id).toBe("note-1");
    expect(getNote(snapshot, "terminal-1")).toBeNull();
    expect(getNote(snapshot, "missing")).toBeNull();
  });

  it("reads legacy text content", () => {
    const legacy = getNotes({
      nodes: [
        {
          id: "note-3",
          type: "note",
          position: { x: 0, y: 0 },
          data: { text: "legacy" },
        },
      ],
      edges: [],
    });
    expect(notePreview(legacy[0])).toBe("legacy");
  });

  it("prefers canonical content when legacy text is also present", () => {
    const note = getNotes({
      nodes: [
        {
          id: "note-4",
          type: "note",
          position: { x: 0, y: 0 },
          data: { content: "current", text: "legacy" },
        },
      ],
      edges: [],
    })[0];

    expect(notePreview(note)).toBe("current");
  });
});
