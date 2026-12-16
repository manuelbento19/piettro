import { useEffect } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { toast } from "sonner";

import { errorMessage } from "@/lib/ipc";
import { promptInstallUpdate } from "@/lib/updater";
import { checkForUpdates } from "@/stores/updater";

const INITIAL_CHECK_DELAY_MS = 3000;

export function useUpdater() {
  useEffect(() => {
    if (!isTauri() || !import.meta.env.PROD) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkForUpdates()
        .then((update) => {
          if (cancelled || !update) return;
          toast(`Piettro v${update.version} is available`, {
            description: "Install the update and restart to get the latest improvements.",
            duration: 12000,
            action: {
              label: "Update",
              onClick: () => {
                void promptInstallUpdate().catch((error) => toast.error(errorMessage(error)));
              },
            },
          });
        })
        .catch(() => {});
    }, INITIAL_CHECK_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
}
