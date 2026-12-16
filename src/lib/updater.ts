import { ask } from "@tauri-apps/plugin-dialog";

import { installUpdate, useUpdaterStore } from "@/stores/updater";

export async function promptInstallUpdate(): Promise<boolean> {
  const { version } = useUpdaterStore.getState();
  if (!version) return false;

  const confirmed = await ask(`Piettro v${version} is available. Install it now and restart?`, {
    title: "Update Piettro",
    kind: "info",
    okLabel: "Install and restart",
    cancelLabel: "Later",
  });
  if (!confirmed) return false;

  await installUpdate();
  return true;
}
