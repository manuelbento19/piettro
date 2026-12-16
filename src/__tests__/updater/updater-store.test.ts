import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkMock, isTauriMock, relaunchMock } = vi.hoisted(() => ({
  checkMock: vi.fn(),
  isTauriMock: vi.fn(() => true),
  relaunchMock: vi.fn(async () => {}),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: isTauriMock }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: relaunchMock }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: checkMock }));

async function loadUpdater() {
  return import("@/stores/updater");
}

function fakeUpdate(overrides: Record<string, unknown> = {}) {
  return {
    version: "1.5.0",
    body: "Release notes",
    close: vi.fn(async () => {}),
    downloadAndInstall: vi.fn(async (onEvent?: (event: unknown) => void) => {
      onEvent?.({ event: "Started", data: { contentLength: 100 } });
      onEvent?.({ event: "Progress", data: { chunkLength: 100 } });
      onEvent?.({ event: "Finished" });
    }),
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetModules();
  isTauriMock.mockReturnValue(true);
  checkMock.mockReset();
  relaunchMock.mockReset();
});

describe("updater store", () => {
  it("does not check outside Tauri", async () => {
    isTauriMock.mockReturnValue(false);
    const { checkForUpdates, useUpdaterStore } = await loadUpdater();

    await expect(checkForUpdates()).resolves.toBeNull();
    expect(checkMock).not.toHaveBeenCalled();
    expect(useUpdaterStore.getState().status).toBe("idle");
  });

  it("reports when the app is up to date", async () => {
    checkMock.mockResolvedValue(null);
    const { checkForUpdates, useUpdaterStore } = await loadUpdater();

    await expect(checkForUpdates()).resolves.toBeNull();
    expect(useUpdaterStore.getState()).toMatchObject({
      status: "up-to-date",
      version: null,
      error: null,
    });
  });

  it("downloads, installs, and relaunches an available update", async () => {
    let finishDownload!: () => void;
    const gate = new Promise<void>((resolve) => {
      finishDownload = resolve;
    });
    const update = fakeUpdate({
      downloadAndInstall: vi.fn(async (onEvent?: (event: unknown) => void) => {
        onEvent?.({ event: "Started", data: { contentLength: 100 } });
        onEvent?.({ event: "Progress", data: { chunkLength: 25 } });
        await gate;
        onEvent?.({ event: "Progress", data: { chunkLength: 75 } });
        onEvent?.({ event: "Finished" });
      }),
    });
    checkMock.mockResolvedValue(update);
    const { checkForUpdates, installUpdate, useUpdaterStore } = await loadUpdater();

    await expect(checkForUpdates()).resolves.toBe(update);
    expect(useUpdaterStore.getState()).toMatchObject({
      status: "available",
      version: "1.5.0",
      notes: "Release notes",
    });

    const installing = installUpdate();
    await vi.waitFor(() => expect(useUpdaterStore.getState().progress).toBe(25));
    expect(useUpdaterStore.getState().status).toBe("downloading");

    finishDownload();
    await installing;

    expect(useUpdaterStore.getState()).toMatchObject({
      status: "installing",
      progress: 100,
    });
    expect(relaunchMock).toHaveBeenCalledOnce();
  });

  it("reports check failures", async () => {
    checkMock.mockRejectedValue(new Error("network unavailable"));
    const { checkForUpdates, useUpdaterStore } = await loadUpdater();

    await expect(checkForUpdates()).rejects.toThrow("network unavailable");
    expect(useUpdaterStore.getState()).toMatchObject({
      status: "error",
      version: null,
      error: "network unavailable",
    });
  });

  it("reports install failures and allows retrying", async () => {
    const update = fakeUpdate({
      downloadAndInstall: vi.fn(async () => {
        throw new Error("signature mismatch");
      }),
    });
    checkMock.mockResolvedValue(update);
    const { checkForUpdates, installUpdate, useUpdaterStore } = await loadUpdater();

    await checkForUpdates();
    await expect(installUpdate()).rejects.toThrow("signature mismatch");
    expect(useUpdaterStore.getState()).toMatchObject({
      status: "error",
      version: "1.5.0",
      error: "signature mismatch",
    });
    expect(relaunchMock).not.toHaveBeenCalled();
  });
});
