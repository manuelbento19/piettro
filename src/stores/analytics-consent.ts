import { create } from "@bentoo/state-man";

import { capture, setAnalyticsConsent, startAnalyticsSession } from "@/lib/analytics";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import * as settingsService from "@/services/settings";

export interface AnalyticsConsentState {
  consent: boolean;
  ready: boolean;
}

const ANALYTICS_CONSENT_INITIAL: AnalyticsConsentState = {
  consent: false,
  ready: false,
};

export const useAnalyticsConsentStore = create(ANALYTICS_CONSENT_INITIAL);

let loadPromise: Promise<boolean> | null = null;

export function loadAnalyticsConsent(): Promise<boolean> {
  loadPromise ??= (async () => {
    let consent: boolean;
    try {
      const stored = await settingsService.get<boolean>(settingsService.ANALYTICS_CONSENT_KEY);
      consent = stored === true;
    } catch {
      consent = false;
    }
    useAnalyticsConsentStore.setState({
      ...useAnalyticsConsentStore.getState(),
      consent,
      ready: true,
    });
    setAnalyticsConsent(consent);
    return consent;
  })();
  return loadPromise;
}

export async function updateAnalyticsConsent(granted: boolean): Promise<void> {
  await settingsService.set(settingsService.ANALYTICS_CONSENT_KEY, granted);
  const previous = useAnalyticsConsentStore.getState().consent;
  useAnalyticsConsentStore.setState({
    ...useAnalyticsConsentStore.getState(),
    consent: granted,
    ready: true,
  });
  setAnalyticsConsent(granted);
  if (granted && !previous) {
    capture(ANALYTICS_EVENTS.analyticsConsentGranted);
    void startAnalyticsSession();
  }
}
