import type { ReactNode } from "react";
import { ScrollText, Trash2 } from "lucide-react";
import { type UseFormReturn } from "react-hook-form";

import { PromptFields } from "@/components/drawers/prompt/fields";
import { PromptPreview } from "@/components/drawers/prompt/preview";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import type { PromptValues } from "@/schemas/prompt";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
  form: UseFormReturn<PromptValues>;
  title: string;
  description: string;
  submitLabel: string;
  submittingLabel: string;
  submitIcon: ReactNode;
  onSubmit: (values: PromptValues) => void | Promise<void>;
  autoFocus?: boolean;
  onDelete?: () => void;
  deleting?: boolean;
};

export function PromptFormDialog({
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
  const { isSubmitting } = form.formState;
  const disabled = isSubmitting || deleting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow="Prompts"
              title={title}
              description={description}
              icon={<ScrollText className="size-5" />}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <PromptFields form={form} autoFocus={autoFocus} />
              <PromptPreview form={form} />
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
