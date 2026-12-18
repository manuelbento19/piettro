import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import type { FieldValues, SubmitHandler, UseFormReturn } from "react-hook-form";

import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";

type Props<TFieldValues extends FieldValues> = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
  form: UseFormReturn<TFieldValues>;
  eyebrow: string;
  headerIcon: ReactNode;
  headerIconColor?: string;
  title: string;
  description: string;
  fields: ReactNode;
  preview: ReactNode;
  submitLabel: string;
  submittingLabel: string;
  submitIcon: ReactNode;
  onSubmit: SubmitHandler<TFieldValues>;
  disabled?: boolean;
  onDelete?: () => void;
  deleting?: boolean;
};

export function DrawerFormDialog<TFieldValues extends FieldValues>({
  open,
  onOpenChange,
  children,
  form,
  eyebrow,
  headerIcon,
  headerIconColor,
  title,
  description,
  fields,
  preview,
  submitLabel,
  submittingLabel,
  submitIcon,
  onSubmit,
  disabled = false,
  onDelete,
  deleting = false,
}: Props<TFieldValues>) {
  const { isSubmitting } = form.formState;
  const formDisabled = isSubmitting || deleting || disabled;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow={eyebrow}
              title={title}
              description={description}
              icon={headerIcon}
              iconColor={headerIconColor}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              {fields}
              {preview}
            </div>

            <DrawerDialogFooter>
              {onDelete ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={onDelete}
                    disabled={formDisabled}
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
              <Button type="submit" disabled={formDisabled} className="h-8 px-4">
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
