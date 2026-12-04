import { useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";

import { removeAgentPreset } from "@/actions/agents";
import { AgentIcon } from "@/components/agents/agent-icon";
import {
  PRESET_DIALOG_CONTENT,
  PresetDialogFooter,
  PresetDialogHeader,
} from "@/components/drawers/preset/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { runAction } from "@/lib/run-action";
import { getProviderName } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import type { AgentPreset } from "@/types/agent";

type Props = {
  preset: AgentPreset;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

export function DeletePresetDialog({ preset, open: openProp, onOpenChange, children }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state, setState } = useAgentsStore();

  const remove = async () => {
    setDeleting(true);
    try {
      if (await runAction(() => removeAgentPreset(setState, preset.id), "Preset deleted")) {
        setOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  const providerName = getProviderName(state.providers, preset.provider);
  const iconColor = PROVIDER_ICON_COLORS[preset.provider];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        showCloseButton={false}
        className={cn(PRESET_DIALOG_CONTENT, "sm:max-w-[460px]")}
      >
        <PresetDialogHeader
          eyebrow="Presets"
          title="Delete preset?"
          description="Remove this preset from the library."
          icon={<Trash2 className="size-5" />}
          destructive
        />

        <div className="px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-card/70 text-muted-foreground"
              style={iconColor ? { color: iconColor } : undefined}
            >
              <AgentIcon provider={preset.provider} className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{preset.name}</p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">{providerName}</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            This action cannot be undone. Terminals already using this preset will fall back to
            their inline configuration.
          </p>
        </div>

        <PresetDialogFooter>
          <div className="flex-1" />
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
              Cancel
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => void remove()}
            disabled={deleting}
            className="h-8 px-4"
          >
            <Trash2 />
            {deleting ? "Deleting…" : "Delete preset"}
          </Button>
        </PresetDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
