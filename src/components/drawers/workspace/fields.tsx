import { Folder, FolderOpen } from "lucide-react";
import { useFormContext } from "react-hook-form";

import { WorkspaceColorPicker, WorkspaceIconPicker } from "@/components/drawers/workspace/pickers";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { CreateWorkspaceValues } from "@/schemas/workspace";

type WorkspaceFieldsValues = Pick<CreateWorkspaceValues, "name" | "icon" | "color" | "projectPath">;

type Props = {
  mode: "create" | "edit";
  colorHex: string;
  projectPath?: string;
  onBrowse?: () => void;
  autoFocus?: boolean;
};

export function WorkspaceFields({
  mode,
  colorHex,
  projectPath,
  onBrowse,
  autoFocus = false,
}: Props) {
  const form = useFormContext<WorkspaceFieldsValues>();

  return (
    <div className="grid content-start gap-4">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl>
              <Input placeholder="sidebar-ui" autoFocus={autoFocus} {...field} />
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

      {mode === "create" ? (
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
                    onClick={onBrowse}
                    {...field}
                  />
                </FormControl>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5"
                  onClick={onBrowse}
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
      ) : (
        <div className="grid gap-2">
          <p className="text-[12px] font-medium">Folder</p>
          <div className="flex h-9 items-center gap-2.5 rounded-lg border border-border/70 bg-muted/20 px-3">
            <Folder className="size-4 shrink-0" style={{ color: colorHex }} />
            <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
              {projectPath}
            </p>
          </div>
          <p className="text-[10px] text-muted-foreground">
            The project folder can’t be changed after creation.
          </p>
        </div>
      )}
    </div>
  );
}
