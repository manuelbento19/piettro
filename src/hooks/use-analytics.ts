import { useEffect } from "react";

import { trackAppLifecycle } from "@/lib/analytics";
import { loadAnalyticsConsent } from "@/stores/analytics-consent";

export function useAnalytics() {
  useEffect(() => {
    let cancelled = false;

    void loadAnalyticsConsent()
      .then((consent) => {
        if (!cancelled && consent) void trackAppLifecycle();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);
}
