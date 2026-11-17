import { createControlNode } from "@/lib/control";
import type { CanvasSnapshot } from "@/types/canvas";
import { describe, expect, it } from "vitest";

const empty: CanvasSnapshot = { nodes: [], edges: [] };

describe("control canvas node", () => {
  it("creates an auto-starting agent from validated params", () => {
    const node = createControlNode(
      {
        provider: "opencode",
        name: " Reviewer ",
        model: "small",
        roleText: "Review changes",
        icon: "code",
        accent: "violet",
      },
      empty,
    );

    expect(node.type).toBe("agent");
    expect(node.data).toMatchObject({
      title: "Reviewer",
      provider: "opencode",
      model: "small",
      roleText: "Review changes",
      icon: "code",
      accent: "violet",
      autoStart: true,
    });
  });

  it("creates a shell terminal without runtime flags", () => {
    const node = createControlNode({}, empty);
    expect(node.type).toBe("terminal");
    expect(node.data.title).toBe("Terminal");
    expect(node.data.autoStart).toBeUndefined();
  });

  it("ignores unknown appearance values", () => {
    const node = createControlNode({ icon: "unknown", accent: "unknown" }, empty);
    expect(node.data.icon).toBeUndefined();
    expect(node.data.accent).toBeUndefined();
  });
});
