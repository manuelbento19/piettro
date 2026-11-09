import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { createAgentPreset } from "@/actions/agents";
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
import { agentPresetDefaults, agentPresetSchema, type AgentPresetValues } from "@/schemas/agent";
import { useAgentsStore } from "@/stores/agents";

type Props = {
  children: ReactNode;
};

export function CreatePresetDialog({ children }: Props) {
  const [open, setOpen] = useState(false);
  const { state, setState } = useAgentsStore();

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: agentPresetDefaults,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset(agentPresetDefaults);
    setOpen(nextOpen);
  };

  const onSubmit = async (values: AgentPresetValues) => {
    try {
      await createAgentPreset(setState, {
        name: values.name.trim(),
        provider: values.provider,
        config: {
          ...(values.model?.trim() ? { model: values.model.trim() } : {}),
          ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
        },
      });
      toast.success("Preset created");
      handleOpenChange(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create preset</DialogTitle>
          <DialogDescription>
            Reusable launch settings, available to every agent terminal.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <PresetFields form={form} providers={state.providers} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit">
                <Plus />
                Create preset
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
