import { isTauri } from "@tauri-apps/api/core";
import { CheckCircle2, CircleAlert, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/ipc";
import { promptInstallUpdate } from "@/lib/updater";
import { checkForUpdates, useUpdaterStore, type UpdaterStatus } from "@/stores/updater";

function StatusIcon({ status, spinning }: { status: UpdaterStatus; spinning: boolean }) {
  const className = spinning ? "size-4 animate-spin" : "size-4";
  if (status === "up-to-date") return <CheckCircle2 className={className} />;
  if (status === "available") return <Download className={className} />;
  if (status === "error") return <CircleAlert className={className} />;
  if (status === "checking" || status === "downloading" || status === "installing") {
    return <LoaderCircle className={className} />;
  }
  return <RefreshCw className={className} />;
}

function isBusy(status: UpdaterStatus): boolean {
  return status === "checking" || status === "downloading" || status === "installing";
}

function statusText(
  status: UpdaterStatus,
  version: string | null,
  progress: number | null,
  error: string | null,
  desktop: boolean,
): string {
  if (!desktop) return "Updates are available in the desktop app.";
  if (status === "checking") return "Checking for updates…";
  if (status === "up-to-date") return `You're on the latest version (v${__APP_VERSION__}).`;
  if (status === "available") return `v${version} is available to install.`;
  if (status === "downloading") {
    return progress === null ? `Downloading v${version}…` : `Downloading v${version}… ${progress}%`;
  }
  if (status === "installing") return "Installing the update and restarting…";
  if (status === "error") return `Could not update${error ? `: ${error}` : "."}`;
  return `You're on v${__APP_VERSION__}. Check for a newer version.`;
}

function actionLabel(status: UpdaterStatus, canInstall: boolean): string {
  if (status === "checking") return "Checking…";
  if (status === "downloading") return "Downloading…";
  if (status === "installing") return "Installing…";
  if (status === "available") return "Update now";
  if (canInstall) return "Try again";
  if (status === "up-to-date") return "Check again";
  return "Check for updates";
}

export function UpdateCard() {
  const { state } = useUpdaterStore();
  const { status, version, progress, error } = state;
  const desktop = isTauri();
  const busy = isBusy(status);
  const canInstall = Boolean(version) && (status === "available" || status === "error");

  const handleCheck = async () => {
    try {
      const update = await checkForUpdates();
      if (!update) toast.success("Piettro is up to date");
    } catch (caught) {
      toast.error(errorMessage(caught));
    }
  };

  const handleInstall = async () => {
    try {
      await promptInstallUpdate();
    } catch (caught) {
      toast.error(errorMessage(caught));
    }
  };

  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground">
          <StatusIcon status={status} spinning={busy} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Updates</p>
          <p
            role="status"
            aria-live="polite"
            className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground"
          >
            {statusText(status, version, progress, error, desktop)}
          </p>
          {status === "downloading" && (
            <div
              role="progressbar"
              aria-label="Update download progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress ?? undefined}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={
                  progress === null
                    ? "h-full w-1/3 animate-pulse rounded-full bg-primary"
                    : "h-full rounded-full bg-primary transition-all"
                }
                style={progress === null ? undefined : { width: `${progress}%` }}
              />
            </div>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant={canInstall ? "default" : "outline"}
          disabled={!desktop || busy}
          onClick={() => void (canInstall ? handleInstall() : handleCheck())}
        >
          {!desktop ? "Desktop only" : actionLabel(status, canInstall)}
        </Button>
      </div>
    </div>
  );
}
