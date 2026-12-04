import { useState, type ReactNode } from "react";

import { removeAgentPreset } from "@/actions/agents";
import { AgentIcon } from "@/components/agents/agent-icon";
import { ConfirmDeleteDialog } from "@/components/drawers/confirm-delete";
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
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={setOpen}
      eyebrow="Presets"
      title="Delete preset?"
      description="Remove this preset from the library."
      entityIcon={<AgentIcon provider={preset.provider} className="size-[18px]" />}
      entityIconStyle={iconColor ? { color: iconColor } : undefined}
      name={preset.name}
      subtitle={providerName}
      warning={
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          This action cannot be undone. Terminals already using this preset will fall back to their
          inline configuration.
        </p>
      }
      confirmLabel="Delete preset"
      pendingLabel="Deleting…"
      pending={deleting}
      onConfirm={() => void remove()}
    >
      {children}
    </ConfirmDeleteDialog>
  );
}
