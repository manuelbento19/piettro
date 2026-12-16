import posthog from "posthog-js";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

const KEY = (import.meta.env.VITE_POSTHOG_KEY ?? "").trim();
const HOST = (import.meta.env.VITE_POSTHOG_HOST ?? "").trim() || "https://us.i.posthog.com";
const VERSION_KEY = "piettro:last_seen_version";
const INSTALLED_KEY = "piettro:installed";

let initialized = false;
let consentGranted = false;
let lifecycleStarted = false;

function canUseAnalytics(): boolean {
  return typeof window !== "undefined" && KEY.length > 0;
}

function isEnabled(): boolean {
  return consentGranted && initialized;
}

export function analyticsAvailable(): boolean {
  return KEY.length > 0;
}

export function initAnalytics(): void {
  if (typeof window !== "undefined" && KEY.length === 0 && import.meta.env.DEV) {
    console.error(
      "VITE_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_KEY is configured",
    );
  }
  if (!canUseAnalytics() || !consentGranted || initialized) return;
  posthog.init(KEY, {
    api_host: HOST,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    persistence: "localStorage",
    disable_session_recording: true,
    // Global handler: captures uncaught errors and unhandled promise rejections as $exception events.
    capture_exceptions: true,
    // Structured logs via posthog.logger only; console output is not forwarded.
    logs: {
      serviceName: "piettro-desktop",
      environment: import.meta.env.MODE,
      serviceVersion: import.meta.env.VITE_APP_VERSION,
    },
  });
  posthog.opt_in_capturing({ captureEventName: false });
  initialized = true;
}

export function setAnalyticsConsent(granted: boolean): void {
  consentGranted = granted;
  if (!granted) {
    if (initialized) {
      posthog.reset();
      posthog.opt_out_capturing();
    }
    return;
  }
  if (!initialized) {
    initAnalytics();
    return;
  }
  posthog.opt_in_capturing({ captureEventName: false });
}

export function capture(event: string, properties?: AnalyticsProps): void {
  if (!isEnabled()) return;
  posthog.capture(event, properties);
}

type LogLevel = "debug" | "info" | "warn" | "error";

/**
 * Dedicated PostHog log line. Goes to PostHog Logs only (not the browser console).
 * Do not pass secrets, user content or other PII in attributes.
 */
export function log(level: LogLevel, message: string, attributes?: AnalyticsProps): void {
  if (!isEnabled()) return;
  try {
    posthog.logger[level](message, attributes);
  } catch {
    // logging must never affect the app
  }
}

export async function trackAppLifecycle(): Promise<void> {
  if (!canUseAnalytics() || !consentGranted || lifecycleStarted) return;
  initAnalytics();
  if (!isEnabled()) return;
  lifecycleStarted = true;

  const version = await getAppVersion();
  const lastSeenVersion = window.localStorage.getItem(VERSION_KEY);
  const installed = window.localStorage.getItem(INSTALLED_KEY);

  if (!installed) {
    capture(ANALYTICS_EVENTS.appInstalled, { version, platform: platformName() });
    window.localStorage.setItem(INSTALLED_KEY, "1");
  } else if (lastSeenVersion && lastSeenVersion !== version) {
    capture(ANALYTICS_EVENTS.appUpdated, {
      version,
      previous_version: lastSeenVersion,
      platform: platformName(),
    });
  }

  window.localStorage.setItem(VERSION_KEY, version);
  capture(ANALYTICS_EVENTS.appOpened, { version, platform: platformName() });
  log("info", "piettro app started", { version, platform: platformName() });

  await setupAnalyticsListeners(version);
}

export async function startAnalyticsSession(): Promise<void> {
  if (!isEnabled() || lifecycleStarted) return;
  lifecycleStarted = true;
  const version = await getAppVersion();
  await setupAnalyticsListeners(version);
}

async function setupAnalyticsListeners(version: string): Promise<void> {
  let closed = false;
  const onClosed = () => {
    if (closed) return;
    closed = true;
    capture(ANALYTICS_EVENTS.appClosed, { version, platform: platformName() });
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
    log("warn", "analytics bridge unavailable");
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
