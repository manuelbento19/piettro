import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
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
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const { update } = useWorkspaces();

  const form = useForm<UpdateWorkspaceValues>({
    resolver: zodResolver(updateWorkspaceSchema),
    defaultValues: toValues(workspace),
  });
  const { isSubmitting } = form.formState;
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
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow="Workspaces"
              title="Edit workspace"
              description="Update the name, icon, and color."
              icon={<WorkspaceGlyph icon={icon} className="size-5" />}
              iconColor={colorHex}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <WorkspaceFields
                mode="edit"
                colorHex={colorHex}
                projectPath={workspace.projectPath}
                autoFocus
              />

              <WorkspacePreview
                icon={icon}
                color={color}
                name={name}
                projectPath={workspace.projectPath}
              />
            </div>

            <DrawerDialogFooter>
              <div className="flex-1" />
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-8 px-3.5 text-muted-foreground">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting} className="h-8 px-4">
                <Check />
                {isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </DrawerDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
