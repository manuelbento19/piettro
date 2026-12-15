import { useState, type ReactNode } from "react";
import { ScrollText } from "lucide-react";

import { removePrompt } from "@/actions/agents";
import { ConfirmDeleteDialog } from "@/components/drawers/confirm-delete";
import { runAction } from "@/lib/run-action";
import { utf8ByteLength } from "@/lib/text";
import { useAgentsStore } from "@/stores/agents";
import type { PromptEntry } from "@/types/agent";

type Props = {
  prompt: PromptEntry;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

export function DeletePromptDialog({ prompt, open: openProp, onOpenChange, children }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { setState } = useAgentsStore();

  const remove = async () => {
    setDeleting(true);
    try {
      if (await runAction(() => removePrompt(setState, prompt.id), "Prompt deleted")) {
        setOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  const bytes = utf8ByteLength(prompt.content);

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={setOpen}
      eyebrow="Prompts"
      title="Delete prompt?"
      description="Remove this prompt from the global vault."
      entityIcon={<ScrollText className="size-[18px]" />}
      name={prompt.name}
      subtitle={`${bytes} ${bytes === 1 ? "byte" : "bytes"}`}
      warning={
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          This action cannot be undone. Agents that selected this prompt will stop receiving it on
          their next launch.
        </p>
      }
      confirmLabel="Delete prompt"
      pendingLabel="Deleting…"
      pending={deleting}
      onConfirm={() => void remove()}
    >
      {children}
    </ConfirmDeleteDialog>
  );
}
