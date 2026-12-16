import posthog from "posthog-js";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://us.i.posthog.com";
const VERSION_KEY = "piettro:last_seen_version";
const INSTALLED_KEY = "piettro:installed";

let enabled = false;

function canUseAnalytics(): boolean {
  return typeof window !== "undefined" && Boolean(KEY);
}

export function initAnalytics(): void {
  if (!canUseAnalytics() || enabled) return;
  posthog.init(KEY!, {
    api_host: HOST,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    persistence: "localStorage",
    disable_session_recording: true,
  });
  enabled = true;
}

export function capture(event: string, properties?: AnalyticsProps): void {
  if (!enabled) return;
  posthog.capture(event, properties);
}

export async function trackAppLifecycle(): Promise<void> {
  if (!canUseAnalytics()) return;
  initAnalytics();
  if (!enabled) return;

  const version = await getAppVersion();
  const lastSeenVersion = window.localStorage.getItem(VERSION_KEY);
  const installed = window.localStorage.getItem(INSTALLED_KEY);

  if (!installed) {
    capture("app_installed", { version, platform: platformName() });
    window.localStorage.setItem(INSTALLED_KEY, "1");
  } else if (lastSeenVersion && lastSeenVersion !== version) {
    capture("app_updated", {
      version,
      previous_version: lastSeenVersion,
      platform: platformName(),
    });
  }

  window.localStorage.setItem(VERSION_KEY, version);
  capture("app_opened", { version, platform: platformName() });

  let closed = false;
  const onClosed = () => {
    if (closed) return;
    closed = true;
    capture("app_closed", { version, platform: platformName() });
  };

  window.addEventListener("beforeunload", onClosed);

  await listenControlAnalytics();
}

async function listenControlAnalytics(): Promise<void> {
  if (!isTauri()) return;
  try {
    await listen<{ name: string; props?: AnalyticsProps }>("control:analytics", (event) => {
      if (!event.payload?.name) return;
      capture(event.payload.name, event.payload.props);
    });
  } catch {
    // analytics bridge unavailable
  }
}

async function getAppVersion(): Promise<string> {
  if (isTauri()) {
    try {
      return await getVersion();
    } catch {
      // fall through
    }
  }
  return import.meta.env.VITE_APP_VERSION ?? "unknown";
}

function platformName(): string {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) return "macos";
  if (ua.includes("win")) return "windows";
  if (ua.includes("linux")) return "linux";
  return "unknown";
}
