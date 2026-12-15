import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { createPrompt } from "@/actions/agents";
import { PromptFormDialog } from "@/components/drawers/prompt/form-dialog";
import { runAction } from "@/lib/run-action";
import { promptDefaults, promptInput, promptSchema, type PromptValues } from "@/schemas/prompt";
import { useAgentsStore } from "@/stores/agents";

type Props = {
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function CreatePromptDialog({ children, open: openProp, onOpenChange }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { setState } = useAgentsStore();

  const form = useForm<PromptValues>({
    resolver: zodResolver(promptSchema),
    defaultValues: promptDefaults,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset(promptDefaults);
    setOpen(nextOpen);
  };

  const onSubmit = async (values: PromptValues) => {
    const created = await runAction(
      () => createPrompt(setState, promptInput(values)),
      "Prompt created",
    );
    if (created) handleOpenChange(false);
  };

  return (
    <PromptFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      form={form}
      title="New prompt"
      description="Reusable instructions available to every agent terminal."
      submitLabel="Create prompt"
      submittingLabel="Creating…"
      submitIcon={<Plus />}
      onSubmit={onSubmit}
      autoFocus
    >
      {children}
    </PromptFormDialog>
  );
}
