import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { createAgentPreset } from "@/actions/agents";
import { PresetFormDialog } from "@/components/drawers/preset/form-dialog";
import { runAction } from "@/lib/run-action";
import {
  agentPresetDefaults,
  agentPresetInput,
  agentPresetSchema,
  type AgentPresetValues,
} from "@/schemas/agent";
import { useAgentsStore } from "@/stores/agents";

type Props = {
  children: ReactNode;
};

export function CreatePresetDialog({ children }: Props) {
  const [open, setOpen] = useState(false);
  const { setState } = useAgentsStore();

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: agentPresetDefaults,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset(agentPresetDefaults);
    setOpen(nextOpen);
  };

  const onSubmit = async (values: AgentPresetValues) => {
    const created = await runAction(
      () => createAgentPreset(setState, agentPresetInput(values)),
      "Preset created",
    );
    if (created) handleOpenChange(false);
  };

  return (
    <PresetFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      form={form}
      title="New preset"
      description="Reusable launch settings, available to every agent terminal."
      submitLabel="Create preset"
      submittingLabel="Creating…"
      submitIcon={<Plus />}
      onSubmit={onSubmit}
      autoFocus
    >
      {children}
    </PresetFormDialog>
  );
}
