import { create } from "@bentoo/state-man";
import { isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

import { errorMessage } from "@/lib/ipc";

export type UpdaterStatus =
  "idle" | "checking" | "up-to-date" | "available" | "downloading" | "installing" | "error";

export interface UpdaterState {
  status: UpdaterStatus;
  version: string | null;
  notes: string | null;
  progress: number | null;
  error: string | null;
}

const INITIAL_STATE: UpdaterState = {
  status: "idle",
  version: null,
  notes: null,
  progress: null,
  error: null,
};

export const useUpdaterStore = create(INITIAL_STATE);

let pendingUpdate: Update | null = null;
let checkPromise: Promise<Update | null> | null = null;
let installPromise: Promise<void> | null = null;

function setState(partial: Partial<UpdaterState>) {
  useUpdaterStore.setState({ ...useUpdaterStore.getState(), ...partial });
}

async function closePendingUpdate() {
  if (!pendingUpdate) return;
  const update = pendingUpdate;
  pendingUpdate = null;
  try {
    await update.close();
  } catch {
    // The update resource may already be closed or consumed.
  }
}

export function checkForUpdates(): Promise<Update | null> {
  if (!isTauri()) return Promise.resolve(null);
  if (checkPromise) return checkPromise;
  if (installPromise) return Promise.reject(new Error("An update is already being installed."));

  checkPromise = (async () => {
    setState({ status: "checking", error: null, progress: null });
    try {
      await closePendingUpdate();
      const update = await check();
      pendingUpdate = update;
      if (!update) {
        setState({ status: "up-to-date", version: null, notes: null });
        return null;
      }
      setState({
        status: "available",
        version: update.version,
        notes: update.body ?? null,
      });
      return update;
    } catch (error) {
      setState({ status: "error", version: null, notes: null, error: errorMessage(error) });
      throw error;
    } finally {
      checkPromise = null;
    }
  })();

  return checkPromise;
}

export function installUpdate(): Promise<void> {
  if (!pendingUpdate) return Promise.reject(new Error("No update is available."));
  if (installPromise) return installPromise;

  const update = pendingUpdate;
  installPromise = (async () => {
    setState({ status: "downloading", progress: 0, error: null });
    let downloaded = 0;
    let total: number | undefined;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength;
          setState({ progress: total && total > 0 ? 0 : null });
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          setState({
            progress:
              total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null,
          });
        } else {
          setState({ status: "installing", progress: 100 });
        }
      });
      setState({ status: "installing", progress: 100 });
      await relaunch();
    } catch (error) {
      setState({ status: "error", progress: null, error: errorMessage(error) });
      throw error;
    } finally {
      installPromise = null;
    }
  })();

  return installPromise;
}
