import { useState, type ReactNode } from "react";
import { Folder, FolderOpen, Plus } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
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
import { createWorkspaceSchema, type CreateWorkspaceValues } from "@/schemas/workspace";

type Props = {
  children: ReactNode;
};

export function CreateWorkspaceDialog({ children }: Props) {
  const [open, setOpen] = useState(false);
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
    try {
      await create(values.name, values.projectPath, values.icon, values.color);
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) form.reset();
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>New workspace</DialogTitle>
          <DialogDescription>Create a workspace for a project folder.</DialogDescription>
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

            <FormField
              control={form.control}
              name="projectPath"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Folder</FormLabel>
                  <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 focus-within:border-primary/60">
                    <Folder className="size-4 shrink-0 text-primary" />
                    <FormControl>
                      <input
                        placeholder="Choose a folder…"
                        className="min-w-0 flex-1 py-2.5 cursor-pointer bg-transparent font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground"
                        readOnly
                        onClick={() => void browse()}
                        {...field}
                      />
                    </FormControl>
                    <Button
                      className="py-3.5"
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void browse()}
                    >
                      <FolderOpen className="size-3.5" />
                      Browse…
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Agents start here. Tip: choose a git repository.
                  </p>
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
                <Plus />
                {isSubmitting ? "Creating…" : "Create workspace"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
