import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { createAgentPreset } from "@/actions/agents";
import { AgentIcon } from "@/components/agents/agent-icon";
import { PresetFields } from "@/components/drawers/preset/fields";
import { PresetPreview } from "@/components/drawers/preset/preview";
import {
  PRESET_DIALOG_CONTENT,
  PresetDialogFooter,
  PresetDialogHeader,
} from "@/components/drawers/preset/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import { runAction } from "@/lib/run-action";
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
  const { isSubmitting } = form.formState;
  const provider = useWatch({ control: form.control, name: "provider" });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset(agentPresetDefaults);
    setOpen(nextOpen);
  };

  const onSubmit = async (values: AgentPresetValues) => {
    const created = await runAction(
      () =>
        createAgentPreset(setState, {
          name: values.name.trim(),
          provider: values.provider,
          config: {
            ...(values.model?.trim() ? { model: values.model.trim() } : {}),
            ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
          },
        }),
      "Preset created",
    );
    if (created) handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent showCloseButton={false} className={PRESET_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <PresetDialogHeader
              eyebrow="Presets"
              title="New preset"
              description="Reusable launch settings, available to every agent terminal."
              icon={<AgentIcon provider={provider} className="size-5" />}
              iconColor={provider ? PROVIDER_ICON_COLORS[provider] : undefined}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <PresetFields form={form} providers={state.providers} autoFocus />
              <PresetPreview form={form} providers={state.providers} />
            </div>

            <PresetDialogFooter>
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting || state.providers.length === 0}
                className="h-8 px-4"
              >
                <Plus />
                {isSubmitting ? "Creating…" : "Create preset"}
              </Button>
            </PresetDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
