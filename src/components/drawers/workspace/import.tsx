import { useEffect } from "react";
import { FileText, Upload } from "lucide-react";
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
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import {
  DEFAULT_WORKSPACE_COLOR,
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_COLOR_HEX,
} from "@/constants/workspace";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import { createWorkspaceSchema, type CreateWorkspaceValues } from "@/schemas/workspace";
import type { PendingWorkspaceImport } from "@/types/workspace";

type Props = {
  pending: PendingWorkspaceImport | null;
  onOpenChange: (open: boolean) => void;
};

export function ImportWorkspaceDialog({ pending, onOpenChange }: Props) {
  const { importOne } = useWorkspaces();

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

  useEffect(() => {
    if (!pending) return;
    form.reset({
      name: pending.preview.name,
      projectPath: "",
      icon: pending.preview.icon ?? DEFAULT_WORKSPACE_ICON,
      color: pending.preview.color ?? DEFAULT_WORKSPACE_COLOR,
    });
  }, [pending, form]);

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
    if (!pending) return;
    const imported = await importOne(pending.path, values);
    if (imported) onOpenChange(false);
  };

  const preview = pending?.preview;
  const counts = preview?.counts;

  return (
    <Dialog open={pending !== null} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={DRAWER_DIALOG_CONTENT}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <DrawerDialogHeader
              eyebrow="Workspaces"
              title="Import workspace"
              description="Review the shared workspace and choose a folder on this machine."
              icon={<WorkspaceGlyph icon={icon} className="size-5" />}
              iconColor={colorHex}
            />

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <div className="grid content-start gap-4">
                {preview && counts ? (
                  <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
                    <div className="flex items-center gap-2">
                      <FileText className="size-3.5 text-muted-foreground" />
                      <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                        File contents
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.notes} notes
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.agents} agents
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.terminals} terminals
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.browsers} browsers
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.edges} edges
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.presets} presets
                      </span>
                      <span className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5">
                        {counts.prompts} prompts
                      </span>
                    </div>
                    {preview.projectPath ? (
                      <p className="text-[10px] leading-relaxed text-muted-foreground">
                        Exported from{" "}
                        <span className="font-mono text-foreground/80">{preview.projectPath}</span>.
                        Choose this machine&apos;s folder below.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <WorkspaceFields
                  mode="create"
                  colorHex={colorHex}
                  onBrowse={() => void browse()}
                  autoFocus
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
                <Upload />
                {isSubmitting ? "Importing…" : "Import workspace"}
              </Button>
            </DrawerDialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
