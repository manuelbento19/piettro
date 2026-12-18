import { useEffect, type ReactNode } from "react";
import { Check } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { DrawerFormDialog } from "@/components/drawers/form-dialog";
import { WorkspaceFields } from "@/components/drawers/workspace/fields";
import { WorkspacePreview } from "@/components/drawers/workspace/preview";
import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_HEX,
} from "@/constants/workspace";
import { useDialogState } from "@/hooks/ui/use-entity-dialog-state";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import { runAction } from "@/lib/run-action";
import { updateWorkspaceSchema, type UpdateWorkspaceValues } from "@/schemas/workspace";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
};

const toValues = (workspace: Workspace): UpdateWorkspaceValues => ({
  name: workspace.name,
  icon: workspace.icon ?? DEFAULT_WORKSPACE_ICON,
  color: workspace.color ?? DEFAULT_WORKSPACE_COLOR,
});

export function EditWorkspaceDialog({ workspace, open: openProp, onOpenChange, children }: Props) {
  const { open, setOpen } = useDialogState({ open: openProp, onOpenChange });
  const { update } = useWorkspaces();

  const form = useForm<UpdateWorkspaceValues>({
    resolver: zodResolver(updateWorkspaceSchema),
    defaultValues: toValues(workspace),
  });
  const icon = useWatch({ control: form.control, name: "icon" });
  const color = useWatch({ control: form.control, name: "color" });
  const name = useWatch({ control: form.control, name: "name" });
  const colorHex = WORKSPACE_COLOR_HEX[color];

  useEffect(() => {
    if (open) form.reset(toValues(workspace));
  }, [open, workspace, form]);

  const onSubmit = async (values: UpdateWorkspaceValues) => {
    const updated = await runAction(
      () => update(workspace.id, values.name, values.icon, values.color),
      "Workspace updated",
    );
    if (updated) setOpen(false);
  };

  return (
    <DrawerFormDialog
      open={open}
      onOpenChange={setOpen}
      form={form}
      eyebrow="Workspaces"
      title="Edit workspace"
      description="Update the name, icon, and color."
      headerIcon={<WorkspaceGlyph icon={icon} className="size-5" />}
      headerIconColor={colorHex}
      fields={
        <WorkspaceFields
          mode="edit"
          colorHex={colorHex}
          projectPath={workspace.projectPath}
          autoFocus
        />
      }
      preview={
        <WorkspacePreview
          icon={icon}
          color={color}
          name={name}
          projectPath={workspace.projectPath}
        />
      }
      submitLabel="Save changes"
      submittingLabel="Saving…"
      submitIcon={<Check />}
      onSubmit={onSubmit}
    >
      {children}
    </DrawerFormDialog>
  );
}
