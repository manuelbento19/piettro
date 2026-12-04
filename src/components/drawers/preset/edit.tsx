import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { removeAgentPreset, updateAgentPreset } from "@/actions/agents";
import { PresetFormDialog } from "@/components/drawers/preset/form-dialog";
import { runAction } from "@/lib/run-action";
import { agentPresetInput, agentPresetSchema, type AgentPresetValues } from "@/schemas/agent";
import { useAgentsStore } from "@/stores/agents";
import type { AgentPreset } from "@/types/agent";

type Props = {
  preset: AgentPreset;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

const toValues = (preset: AgentPreset): AgentPresetValues => ({
  name: preset.name,
  provider: preset.provider,
  model: preset.config.model ?? "",
  agent: preset.config.agent ?? "",
});

export function EditPresetDialog({ preset, open: openProp, onOpenChange, children }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { setState } = useAgentsStore();

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: toValues(preset),
  });

  useEffect(() => {
    if (open) form.reset(toValues(preset));
  }, [open, preset, form]);

  const onSubmit = async (values: AgentPresetValues) => {
    const updated = await runAction(
      () => updateAgentPreset(setState, preset.id, agentPresetInput(values)),
      "Preset updated",
    );
    if (updated) setOpen(false);
  };

  const onDelete = async () => {
    setDeleting(true);
    try {
      if (await runAction(() => removeAgentPreset(setState, preset.id), "Preset deleted")) {
        setOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PresetFormDialog
      open={open}
      onOpenChange={setOpen}
      form={form}
      title="Edit preset"
      description="Update the name, provider, and launch configuration."
      submitLabel="Save changes"
      submittingLabel="Saving…"
      submitIcon={<Check />}
      onSubmit={onSubmit}
      onDelete={() => void onDelete()}
      deleting={deleting}
    >
      {children}
    </PresetFormDialog>
  );
}
