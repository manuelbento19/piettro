import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  captureMock,
  getVersionMock,
  initMock,
  isTauriMock,
  listenMock,
  logMocks,
  optInMock,
  optOutMock,
  resetMock,
} = vi.hoisted(() => ({
  captureMock: vi.fn(),
  getVersionMock: vi.fn(),
  initMock: vi.fn(),
  isTauriMock: vi.fn(),
  listenMock: vi.fn(),
  logMocks: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  optInMock: vi.fn(),
  optOutMock: vi.fn(),
  resetMock: vi.fn(),
}));

vi.mock("posthog-js", () => ({
  default: {
    init: initMock,
    capture: captureMock,
    opt_in_capturing: optInMock,
    opt_out_capturing: optOutMock,
    reset: resetMock,
    logger: logMocks,
  },
}));

vi.mock("@tauri-apps/api/app", () => ({ getVersion: getVersionMock }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: isTauriMock }));
vi.mock("@tauri-apps/api/event", () => ({ listen: listenMock }));

async function loadAnalytics() {
  return import("@/lib/analytics");
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
  vi.stubEnv("VITE_POSTHOG_HOST", "https://us.i.posthog.com");
  getVersionMock.mockResolvedValue("1.3.0");
  isTauriMock.mockReturnValue(false);
  listenMock.mockResolvedValue(() => {});
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("analytics consent gating", () => {
  it("does not initialize, capture, or log before consent is granted", async () => {
    const analytics = await loadAnalytics();

    expect(analytics.analyticsAvailable()).toBe(true);
    analytics.initAnalytics();
    analytics.capture("app_opened", { version: "1.3.0" });
    analytics.log("info", "started");

    expect(initMock).not.toHaveBeenCalled();
    expect(captureMock).not.toHaveBeenCalled();
    expect(logMocks.info).not.toHaveBeenCalled();
  });

  it("initializes PostHog and opts in after consent is granted", async () => {
    const analytics = await loadAnalytics();

    analytics.setAnalyticsConsent(true);
    analytics.capture("app_opened", { version: "1.3.0" });
    analytics.log("info", "started", { version: "1.3.0" });

    expect(initMock).toHaveBeenCalledWith(
      "phc_test",
      expect.objectContaining({
        api_host: "https://us.i.posthog.com",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        persistence: "localStorage",
        disable_session_recording: true,
        capture_exceptions: true,
      }),
    );
    expect(optInMock).toHaveBeenCalledWith({ captureEventName: false });
    expect(captureMock).toHaveBeenCalledWith("app_opened", { version: "1.3.0" });
    expect(logMocks.info).toHaveBeenCalledWith("started", { version: "1.3.0" });
  });

  it("resets and opts out on revoke, and opts in again without reinitializing", async () => {
    const analytics = await loadAnalytics();

    analytics.setAnalyticsConsent(true);
    analytics.setAnalyticsConsent(false);

    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(optOutMock).toHaveBeenCalledTimes(1);

    analytics.capture("app_opened");
    expect(captureMock).not.toHaveBeenCalled();

    analytics.setAnalyticsConsent(true);

    expect(initMock).toHaveBeenCalledTimes(1);
    expect(optInMock).toHaveBeenCalledTimes(2);
  });

  it("tracks app lifecycle once consent exists and guards duplicate listeners", async () => {
    isTauriMock.mockReturnValue(true);
    const analytics = await loadAnalytics();

    await analytics.trackAppLifecycle();
    expect(getVersionMock).not.toHaveBeenCalled();

    analytics.setAnalyticsConsent(true);
    await analytics.trackAppLifecycle();
    await analytics.trackAppLifecycle();

    expect(captureMock).toHaveBeenCalledWith(
      "app_installed",
      expect.objectContaining({ version: "1.3.0" }),
    );
    expect(captureMock).toHaveBeenCalledWith(
      "app_opened",
      expect.objectContaining({ version: "1.3.0" }),
    );
    expect(captureMock.mock.calls.filter(([eventName]) => eventName === "app_opened")).toHaveLength(
      1,
    );

    window.localStorage.setItem("piettro:last_seen_version", "1.2.0");
    window.dispatchEvent(new Event("beforeunload"));
    window.dispatchEvent(new Event("beforeunload"));

    expect(captureMock).toHaveBeenCalledWith(
      "app_closed",
      expect.objectContaining({ version: "1.3.0" }),
    );
    expect(captureMock.mock.calls.filter(([eventName]) => eventName === "app_closed")).toHaveLength(
      1,
    );
  });

  it("forwards backend control analytics events when consented", async () => {
    isTauriMock.mockReturnValue(true);
    let handler:
      ((event: { payload: { name: string; props?: Record<string, boolean> } }) => void) | undefined;
    listenMock.mockImplementation(async (_event: string, callback: typeof handler) => {
      handler = callback;
      return () => {};
    });
    const analytics = await loadAnalytics();

    analytics.setAnalyticsConsent(true);
    await analytics.trackAppLifecycle();

    expect(listenMock).toHaveBeenCalledWith("control:analytics", expect.any(Function));
    handler?.({ payload: { name: "workspace_created", props: { has_icon: true } } });

    expect(captureMock).toHaveBeenCalledWith("workspace_created", { has_icon: true });
  });
});
