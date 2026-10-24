import { DEFAULT_SIZES } from "@/constants/canvas";
import { nextGridPosition } from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import { describe, expect, it } from "vitest";

describe("canvas mapping", () => {
  it("has sizes for all node kinds", () => {
    expect(DEFAULT_SIZES.note.width).toBeGreaterThan(0);
    expect(DEFAULT_SIZES.terminal.height).toBeGreaterThan(0);
    expect(DEFAULT_SIZES.agent.height).toBeGreaterThan(0);
  });

  it("generates ids", () => {
    expect(generateRandomId()).toBeTruthy();
    expect(generateRandomId()).not.toBe(generateRandomId());
  });

  it("places new nodes on a free grid cell", () => {
    const center = { x: 0, y: 0 };
    const first = nextGridPosition([], center);
    const second = nextGridPosition([{ position: first }], center);
    expect(first).not.toEqual(second);
  });
});
