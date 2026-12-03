import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reportError } from "@/lib/ipc";

const { errorMock } = vi.hoisted(() => ({ errorMock: vi.fn() }));

vi.mock("sonner", () => ({ toast: { error: errorMock } }));

describe("reportError", () => {
  beforeEach(() => {
    errorMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs and shows the message with a stable id", () => {
    reportError(new Error("boom"), "canvas-save");

    expect(console.error).toHaveBeenCalledWith("boom");
    expect(errorMock).toHaveBeenCalledWith("boom", { id: "canvas-save" });
  });

  it("shows the message without an id", () => {
    reportError("plain failure");

    expect(console.error).toHaveBeenCalledWith("plain failure");
    expect(errorMock).toHaveBeenCalledWith("plain failure");
  });
});
