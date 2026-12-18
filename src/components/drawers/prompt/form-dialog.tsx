import type { ReactNode } from "react";
import { ScrollText } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";

import { DrawerFormDialog } from "@/components/drawers/form-dialog";
import { PromptFields } from "@/components/drawers/prompt/fields";
import { PromptPreview } from "@/components/drawers/prompt/preview";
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

export function PromptFormDialog({ form, autoFocus = false, ...props }: Props) {
  return (
    <DrawerFormDialog
      {...props}
      form={form}
      eyebrow="Prompts"
      headerIcon={<ScrollText className="size-5" />}
      fields={<PromptFields form={form} autoFocus={autoFocus} />}
      preview={<PromptPreview form={form} />}
    />
  );
}
