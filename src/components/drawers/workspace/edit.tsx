import { useEffect, useState, type ReactNode } from "react";
import { Check, Folder } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import {
  DRAWER_DIALOG_CONTENT,
  DrawerDialogFooter,
  DrawerDialogHeader,
} from "@/components/drawers/shell";
import { WorkspaceColorPicker, WorkspaceIconPicker } from "@/components/drawers/workspace/pickers";
import { WorkspacePreview } from "@/components/drawers/workspace/preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_HEX,
} from "@/constants/workspace";
import { useWorkspaces } from "@/hooks/use-workspaces";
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
              <div className="grid content-start gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input placeholder="sidebar-ui" autoFocus {...field} />
                      </FormControl>
                      <p className="text-[10px] text-muted-foreground">
                        Shown in the sidebar and window title.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="icon"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Icon</FormLabel>
                      <WorkspaceIconPicker value={field.value} onChange={field.onChange} />
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="color"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Color</FormLabel>
                      <WorkspaceColorPicker value={field.value} onChange={field.onChange} />
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid gap-2">
                  <p className="text-[12px] font-medium">Folder</p>
                  <div className="flex h-9 items-center gap-2.5 rounded-lg border border-border/70 bg-muted/20 px-3">
                    <Folder className="size-4 shrink-0" style={{ color: colorHex }} />
                    <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                      {workspace.projectPath}
                    </p>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    The project folder can’t be changed after creation.
                  </p>
                </div>
              </div>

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
