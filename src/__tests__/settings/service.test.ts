import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import * as settingsService from "@/services/settings";

beforeEach(() => {
  invokeMock.mockReset();
});

describe("settings service", () => {
  it("reads and writes raw JSON settings", async () => {
    invokeMock.mockResolvedValueOnce("dark").mockResolvedValueOnce(undefined);

    await expect(settingsService.get<string>("theme")).resolves.toBe("dark");
    await settingsService.set("theme", "light");

    expect(invokeMock).toHaveBeenNthCalledWith(1, "settings_get", { key: "theme" });
    expect(invokeMock).toHaveBeenNthCalledWith(2, "settings_set", {
      key: "theme",
      value: "light",
    });
  });

  it("stores the active workspace under the shared key", async () => {
    invokeMock.mockResolvedValue(undefined);

    await settingsService.setActiveWorkspace("ws-1");
    await settingsService.setActiveWorkspace(null);

    expect(invokeMock).toHaveBeenNthCalledWith(1, "settings_set", {
      key: settingsService.LAST_WORKSPACE_KEY,
      value: "ws-1",
    });
    expect(invokeMock).toHaveBeenNthCalledWith(2, "settings_set", {
      key: settingsService.LAST_WORKSPACE_KEY,
      value: null,
    });
  });
});
