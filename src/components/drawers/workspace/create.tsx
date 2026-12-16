import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { WorkspaceFields } from "@/components/drawers/workspace/fields";
import { WorkspacePreview } from "@/components/drawers/workspace/preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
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
  const { isSubmitting } = form.formState;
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
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow="Workspaces"
              title="New workspace"
              description="Create a workspace for a project folder."
              icon={<WorkspaceGlyph icon={icon} className="size-5" />}
              iconColor={colorHex}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <WorkspaceFields
                mode="create"
                colorHex={colorHex}
                onBrowse={() => void browse()}
                autoFocus
              />

              <WorkspacePreview icon={icon} color={color} name={name} projectPath={projectPath} />
            </div>

            <DrawerDialogFooter>
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting} className="h-8 px-4">
                <Plus />
                {isSubmitting ? "Creating…" : "Create workspace"}
              </Button>
            </DrawerDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
