import { useState, type ReactNode } from "react";
import { Folder, FolderOpen, Plus } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { createWorkspace } from "@/actions/workspace";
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
import { cn } from "cn";
import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_CHOICES,
  WORKSPACE_COLOR_HEX,
  WORKSPACE_ICON_CHOICES,
  WORKSPACE_ICON_COMPONENTS,
} from "@/constants/workspace";
import { createWorkspaceSchema, type CreateWorkspaceValues } from "@/schemas/workspace";
import { useWorkspacesStore } from "@/stores/workspaces";

type Props = {
  children: ReactNode;
};

export function CreateWorkspaceDialog({ children }: Props) {
  const [open, setOpen] = useState(false);
  const { setState } = useWorkspacesStore();

  const form = useForm<CreateWorkspaceValues>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: {
      name: "",
      projectPath: "",
      icon: DEFAULT_WORKSPACE_ICON,
      color: DEFAULT_WORKSPACE_COLOR,
    },
  });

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

  const onSubmit = (values: CreateWorkspaceValues) => {
    const workspace = createWorkspace(setState, values);
    setState((prev) => ({ ...prev!, activeId: workspace.id }));
    setOpen(false);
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
                  <div className="flex flex-wrap gap-2">
                    {WORKSPACE_ICON_CHOICES.map((choice) => {
                      const Icon = WORKSPACE_ICON_COMPONENTS[choice];
                      const selected = choice === field.value;
                      return (
                        <button
                          key={choice}
                          type="button"
                          aria-label={`Icon ${choice}`}
                          aria-pressed={selected}
                          onClick={() => field.onChange(choice)}
                          className={cn(
                            "flex size-10 items-center justify-center rounded-[9px] border transition-colors",
                            selected
                              ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/40"
                              : "border-border bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <Icon className="size-4" />
                        </button>
                      );
                    })}
                  </div>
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
                  <div className="flex items-center gap-2.5">
                    {WORKSPACE_COLOR_CHOICES.map((choice) => {
                      const selected = choice === field.value;
                      return (
                        <button
                          key={choice}
                          type="button"
                          aria-label={`Color ${choice}`}
                          aria-pressed={selected}
                          onClick={() => field.onChange(choice)}
                          className={cn(
                            "size-7 rounded-full transition-opacity",
                            selected
                              ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                              : "hover:opacity-80",
                          )}
                          style={{ backgroundColor: WORKSPACE_COLOR_HEX[choice] }}
                        />
                      );
                    })}
                  </div>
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
              <Button type="submit">
                <Plus />
                Create workspace
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
