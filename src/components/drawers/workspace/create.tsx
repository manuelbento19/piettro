import { useState, type ReactNode } from "react";
import { Folder, FolderOpen, Plus } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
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
  const icon = useWatch({ control: form.control, name: "icon" });
  const color = useWatch({ control: form.control, name: "color" });
  const name = useWatch({ control: form.control, name: "name" });
  const projectPath = useWatch({ control: form.control, name: "projectPath" });
  const colorHex = WORKSPACE_COLOR_HEX[color];

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) form.reset();
    setOpen(nextOpen);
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
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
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

                <FormField
                  control={form.control}
                  name="projectPath"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Folder</FormLabel>
                      <div className="flex h-9 items-center gap-2.5 rounded-lg border border-input bg-card/40 pr-1 pl-3 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive has-[[aria-invalid=true]]:ring-3 has-[[aria-invalid=true]]:ring-destructive/20">
                        <Folder className="size-4 shrink-0" style={{ color: colorHex }} />
                        <FormControl>
                          <input
                            placeholder="Choose a folder…"
                            className="h-9 min-w-0 flex-1 cursor-pointer bg-transparent font-mono text-[12px] outline-none placeholder:text-muted-foreground"
                            readOnly
                            onClick={() => void browse()}
                            {...field}
                          />
                        </FormControl>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-7 px-2.5"
                          onClick={() => void browse()}
                        >
                          <FolderOpen className="size-3.5" />
                          Browse
                        </Button>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        Agents start here. Tip: choose a git repository.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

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
