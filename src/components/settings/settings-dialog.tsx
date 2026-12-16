import { useState, type ReactNode } from "react";
import { Settings2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { AboutSettings } from "@/components/settings/about-settings";
import { ThemeSelector } from "@/components/settings/theme-selector";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { analyticsAvailable } from "@/lib/analytics";
import { errorMessage } from "@/lib/ipc";
import { useAnalyticsConsentStore, updateAnalyticsConsent } from "@/stores/analytics-consent";

export function SettingsDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const {
    state: { consent, ready },
  } = useAnalyticsConsentStore();
  const available = analyticsAvailable();

  const handleConsentChange = async (checked: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      await updateAnalyticsConsent(checked);
      toast.success(checked ? "Analytics enabled" : "Analytics disabled");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <DrawerDialogHeader
          eyebrow="Preferences"
          title="Settings"
          description="Manage how Piettro behaves on this device."
          icon={<Settings2 className="size-5" />}
        />

        <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-5">
          <section className="grid gap-3">
            <div className="grid gap-1">
              <h3 className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Appearance
              </h3>
              <p className="text-[12px] text-muted-foreground">
                Choose how Piettro looks on this device. System follows your OS setting.
              </p>
            </div>
            <ThemeSelector />
          </section>

          <section className="grid gap-3">
            <h3 className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Privacy
            </h3>
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="grid min-w-0 gap-1.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-muted-foreground" />
                  <Label htmlFor="analytics-consent" className="text-sm font-medium">
                    Share anonymous usage analytics
                  </Label>
                </div>
                <p
                  id="analytics-consent-description"
                  className="text-[12px] leading-relaxed text-muted-foreground"
                >
                  Sends anonymous event names, app version, and platform. Never includes workspace
                  paths, notes, prompts, or terminal and agent content.
                </p>
                {!available ? (
                  <p className="text-[11px] text-muted-foreground">
                    Analytics is unavailable in this build.
                  </p>
                ) : !ready ? (
                  <p className="text-[11px] text-muted-foreground">Loading preference…</p>
                ) : null}
              </div>
              <Switch
                id="analytics-consent"
                checked={consent}
                disabled={!available || !ready || saving}
                aria-describedby="analytics-consent-description"
                onCheckedChange={(checked) => void handleConsentChange(checked)}
                className="mt-0.5"
              />
            </div>
          </section>

          <AboutSettings />
        </div>

        <DrawerDialogFooter>
          <span className="text-[11px] text-muted-foreground">
            Changes are saved automatically.
          </span>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Done
            </Button>
          </DialogClose>
        </DrawerDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
