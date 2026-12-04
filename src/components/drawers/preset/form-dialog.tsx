import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";

import { AgentIcon } from "@/components/agents/agent-icon";
import { PresetFields } from "@/components/drawers/preset/fields";
import { PresetPreview } from "@/components/drawers/preset/preview";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import type { AgentPresetValues } from "@/schemas/agent";
import { useAgentsStore } from "@/stores/agents";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
  form: UseFormReturn<AgentPresetValues>;
  title: string;
  description: string;
  submitLabel: string;
  submittingLabel: string;
  submitIcon: ReactNode;
  onSubmit: (values: AgentPresetValues) => void | Promise<void>;
  autoFocus?: boolean;
  onDelete?: () => void;
  deleting?: boolean;
};

export function PresetFormDialog({
  open,
  onOpenChange,
  children,
  form,
  title,
  description,
  submitLabel,
  submittingLabel,
  submitIcon,
  onSubmit,
  autoFocus = false,
  onDelete,
  deleting = false,
}: Props) {
  const { state } = useAgentsStore();
  const provider = useWatch({ control: form.control, name: "provider" });
  const { isSubmitting } = form.formState;
  const disabled = isSubmitting || deleting || state.providers.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow="Presets"
              title={title}
              description={description}
              icon={<AgentIcon provider={provider} className="size-5" />}
              iconColor={provider ? PROVIDER_ICON_COLORS[provider] : undefined}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <PresetFields form={form} providers={state.providers} autoFocus={autoFocus} />
              <PresetPreview form={form} providers={state.providers} />
            </div>

            <DrawerDialogFooter>
              {onDelete ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={onDelete}
                    disabled={disabled}
                  >
                    <Trash2 />
                    {deleting ? "Deleting…" : "Delete"}
                  </Button>
                  <span className="h-5 w-px bg-border/70" />
                </>
              ) : null}
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={disabled} className="h-8 px-4">
                {submitIcon}
                {isSubmitting ? submittingLabel : submitLabel}
              </Button>
            </DrawerDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
