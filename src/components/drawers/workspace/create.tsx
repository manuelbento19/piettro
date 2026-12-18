import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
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
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import { runAction } from "@/lib/run-action";
import { createWorkspaceSchema, type CreateWorkspaceValues } from "@/schemas/workspace";

type Props = {
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function CreateWorkspaceDialog({ children, open: openProp, onOpenChange }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const { create } = useWorkspaces();

  const form = useForm<CreateWorkspaceValues>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: {
      name: "",
      projectPath: "",
      icon: DEFAULT_WORKSPACE_ICON,
      color: DEFAULT_WORKSPACE_COLOR,
    },
  });
  const icon = useWatch({ control: form.control, name: "icon" });
  const color = useWatch({ control: form.control, name: "color" });
  const name = useWatch({ control: form.control, name: "name" });
  const projectPath = useWatch({ control: form.control, name: "projectPath" });
  const colorHex = WORKSPACE_COLOR_HEX[color];

  const setOpen = (nextOpen: boolean) => {
    if (!nextOpen) form.reset();
    if (openProp === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const browse = async () => {
    try {
      const selected = await openDialog({ directory: true, multiple: false });
      if (typeof selected === "string") {
        form.setValue("projectPath", selected, { shouldValidate: true, shouldDirty: true });
      }
    } catch {
      form.setError("projectPath", {
        message: "Folder picker is unavailable here. Run the desktop app instead.",
      });
    }
  };

  const onSubmit = async (values: CreateWorkspaceValues) => {
    const created = await runAction(
      () => create(values.name, values.projectPath, values.icon, values.color),
      "Workspace created",
    );
    if (created) setOpen(false);
  };

  return (
    <DrawerFormDialog
      open={open}
      onOpenChange={setOpen}
      form={form}
      eyebrow="Workspaces"
      title="New workspace"
      description="Create a workspace for a project folder."
      headerIcon={<WorkspaceGlyph icon={icon} className="size-5" />}
      headerIconColor={colorHex}
      fields={
        <WorkspaceFields
          mode="create"
          colorHex={colorHex}
          onBrowse={() => void browse()}
          autoFocus
        />
      }
      preview={<WorkspacePreview icon={icon} color={color} name={name} projectPath={projectPath} />}
      submitLabel="Create workspace"
      submittingLabel="Creating…"
      submitIcon={<Plus />}
      onSubmit={onSubmit}
    >
      {children}
    </DrawerFormDialog>
  );
}
