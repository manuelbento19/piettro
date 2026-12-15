import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { removePrompt, updatePrompt } from "@/actions/agents";
import { PromptFormDialog } from "@/components/drawers/prompt/form-dialog";
import { runAction } from "@/lib/run-action";
import { promptInput, promptSchema, type PromptValues } from "@/schemas/prompt";
import { useAgentsStore } from "@/stores/agents";
import type { PromptEntry } from "@/types/agent";

type Props = {
  prompt: PromptEntry;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

const toValues = (prompt: PromptEntry): PromptValues => ({
  name: prompt.name,
  content: prompt.content,
});

export function EditPromptDialog({ prompt, open: openProp, onOpenChange, children }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { setState } = useAgentsStore();

  const form = useForm<PromptValues>({
    resolver: zodResolver(promptSchema),
    defaultValues: toValues(prompt),
  });

  useEffect(() => {
    if (open) form.reset(toValues(prompt));
  }, [open, prompt, form]);

  const onSubmit = async (values: PromptValues) => {
    const updated = await runAction(
      () => updatePrompt(setState, prompt.id, promptInput(values)),
      "Prompt updated",
    );
    if (updated) setOpen(false);
  };

  const onDelete = async () => {
    setDeleting(true);
    try {
      if (await runAction(() => removePrompt(setState, prompt.id), "Prompt deleted")) {
        setOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PromptFormDialog
      open={open}
      onOpenChange={setOpen}
      form={form}
      title="Edit prompt"
      description="Update the name and instructions stored in the vault."
      submitLabel="Save changes"
      submittingLabel="Saving…"
      submitIcon={<Check />}
      onSubmit={onSubmit}
      onDelete={() => void onDelete()}
      deleting={deleting}
    >
      {children}
    </PromptFormDialog>
  );
}
