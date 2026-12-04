import { useEffect, useState, type ReactNode } from "react";
import { Check, Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { removeAgentPreset, updateAgentPreset } from "@/actions/agents";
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
  const [deleting, setDeleting] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { state, setState } = useAgentsStore();

  const form = useForm<AgentPresetValues>({
    resolver: zodResolver(agentPresetSchema),
    defaultValues: toValues(preset),
  });
  const { isSubmitting } = form.formState;
  const provider = useWatch({ control: form.control, name: "provider" });

  useEffect(() => {
    if (open) form.reset(toValues(preset));
  }, [open, preset, form]);

  const onSubmit = async (values: AgentPresetValues) => {
    const updated = await runAction(
      () =>
        updateAgentPreset(setState, preset.id, {
          name: values.name.trim(),
          provider: values.provider,
          config: {
            ...(values.model?.trim() ? { model: values.model.trim() } : {}),
            ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
          },
        }),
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
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={PRESET_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <PresetDialogHeader
              eyebrow="Presets"
              title="Edit preset"
              description="Update the name, provider, and launch configuration."
              icon={<AgentIcon provider={provider} className="size-5" />}
              iconColor={provider ? PROVIDER_ICON_COLORS[provider] : undefined}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <PresetFields form={form} providers={state.providers} />
              <PresetPreview form={form} providers={state.providers} />
            </div>

            <PresetDialogFooter>
              <Button
                type="button"
                variant="ghost"
                className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void onDelete()}
                disabled={deleting || isSubmitting}
              >
                <Trash2 />
                {deleting ? "Deleting…" : "Delete"}
              </Button>
              <span className="h-5 w-px bg-border/70" />
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting || deleting || state.providers.length === 0}
                className="h-8 px-4"
              >
                <Check />
                {isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </PresetDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
