import type { ReactNode } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";

import { AgentIcon } from "@/components/agents/agent-icon";
import { DrawerFormDialog } from "@/components/drawers/form-dialog";
import { PresetFields } from "@/components/drawers/preset/fields";
import { PresetPreview } from "@/components/drawers/preset/preview";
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

export function PresetFormDialog({ form, autoFocus = false, ...props }: Props) {
  const { state } = useAgentsStore();
  const provider = useWatch({ control: form.control, name: "provider" });

  return (
    <DrawerFormDialog
      {...props}
      form={form}
      eyebrow="Presets"
      headerIcon={<AgentIcon provider={provider} className="size-5" />}
      headerIconColor={provider ? PROVIDER_ICON_COLORS[provider] : undefined}
      fields={<PresetFields form={form} providers={state.providers} autoFocus={autoFocus} />}
      preview={<PresetPreview form={form} providers={state.providers} />}
      disabled={state.providers.length === 0}
    />
  );
}
