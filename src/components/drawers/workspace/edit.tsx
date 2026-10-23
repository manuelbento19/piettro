import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { updateWorkspace } from "@/actions/workspace";
import { WorkspaceColorPicker, WorkspaceIconPicker } from "@/components/drawers/workspace/pickers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { DEFAULT_WORKSPACE_COLOR, DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { updateWorkspaceSchema, type UpdateWorkspaceValues } from "@/schemas/workspace";
import { useWorkspacesStore } from "@/stores/workspaces";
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
  const { setState } = useWorkspacesStore();

  const form = useForm<UpdateWorkspaceValues>({
    resolver: zodResolver(updateWorkspaceSchema),
    defaultValues: toValues(workspace),
  });

  useEffect(() => {
    if (open) form.reset(toValues(workspace));
  }, [open, workspace, form]);

  const onSubmit = (values: UpdateWorkspaceValues) => {
    updateWorkspace(setState, workspace.id, values);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Edit workspace</DialogTitle>
          <DialogDescription>Update the name, icon and color.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="sidebar-ui" className="py-5" autoFocus {...field} />
                  </FormControl>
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

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit">
                <Check />
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
