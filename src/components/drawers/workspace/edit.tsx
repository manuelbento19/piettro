import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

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
import { useWorkspaces } from "@/hooks/use-workspaces";
import { errorMessage } from "@/lib/ipc";
import { updateWorkspaceSchema, type UpdateWorkspaceValues } from "@/schemas/workspace";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  children: ReactNode;
};

const toValues = (workspace: Workspace): UpdateWorkspaceValues => ({
  name: workspace.name,
  icon: workspace.icon ?? DEFAULT_WORKSPACE_ICON,
  color: workspace.color ?? DEFAULT_WORKSPACE_COLOR,
});

export function EditWorkspaceDialog({ workspace, children }: Props) {
  const [open, setOpen] = useState(false);
  const { update } = useWorkspaces();

  const form = useForm<UpdateWorkspaceValues>({
    resolver: zodResolver(updateWorkspaceSchema),
    defaultValues: toValues(workspace),
  });
  const { isSubmitting } = form.formState;

  useEffect(() => {
    if (open) form.reset(toValues(workspace));
  }, [open, workspace, form]);

  const onSubmit = async (values: UpdateWorkspaceValues) => {
    try {
      await update(workspace.id, values.name, values.icon, values.color);
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(workspace.id);
      toast.success("Workspace ID copied");
    } catch (error) {
      toast.error(errorMessage(error));
    }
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
            <div className="flex flex-col gap-2">
              <FormLabel>Workspace ID</FormLabel>
              <div className="flex gap-2">
                <Input readOnly value={workspace.id} className="py-5 font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  onClick={copyId}
                  aria-label="Copy workspace ID"
                >
                  <Copy />
                  Copy
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Use this ID with the CLI, for example: piettro &lt;workspace-id&gt; nodes
              </p>
            </div>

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
              <Button type="submit" disabled={isSubmitting}>
                <Check />
                {isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
