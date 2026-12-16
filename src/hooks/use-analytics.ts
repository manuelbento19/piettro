import { useEffect } from "react";

import { trackAppLifecycle } from "@/lib/analytics";

export function useAnalytics() {
  useEffect(() => {
    void trackAppLifecycle();
  }, []);
}
