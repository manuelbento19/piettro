import { useEffect, useState, type ReactNode } from "react";
import { Check, Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { removeAgentPreset, updateAgentPreset } from "@/actions/agents";
import { PresetFields } from "@/components/drawers/preset/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { errorMessage } from "@/lib/ipc";
import { type AgentPresetValues, agentPresetSchema } from "@/schemas/agent";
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
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state, setState } = useAgentsStore();

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: toValues(preset),
  });

  useEffect(() => {
    if (open) form.reset(toValues(preset));
  }, [open, preset, form]);

  const onSubmit = async (values: AgentPresetValues) => {
    try {
      await updateAgentPreset(setState, preset.id, {
        name: values.name.trim(),
        provider: values.provider,
        config: {
          ...(values.model?.trim() ? { model: values.model.trim() } : {}),
          ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
        },
      });
      toast.success("Preset updated");
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const onDelete = async () => {
    try {
      await removeAgentPreset(setState, preset.id);
      toast.success("Preset deleted");
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit preset</DialogTitle>
          <DialogDescription>Update the name, provider and launch config.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <PresetFields form={form} providers={state.providers} />
            <DialogFooter>
              <Button type="button" variant="destructive" onClick={onDelete}>
                <Trash2 />
                Delete
              </Button>
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit">
                <Check />
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
