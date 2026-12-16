import { useMemo, useState, type ReactNode } from "react";
import { Download, Upload } from "lucide-react";

import {
  Command as CommandRoot,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ImportWorkspaceDialog } from "@/components/drawers/workspace/import";
import { useKeyboardShortcut } from "@/hooks/ui/use-keyboard";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import type { Command } from "@/types/command";
import { getWorkspaceIcon } from "@/lib/workspace";
import type { PendingWorkspaceImport } from "@/types/workspace";

interface CommandPaletteProps {
  children: ReactNode;
}

export function CommandPalette({ children }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [importPending, setImportPending] = useState<PendingWorkspaceImport | null>(null);
  const { workspaces, activeId, select, exportOne, pickImportFile } = useWorkspaces();

  const groups = useMemo(() => {
    const commands: Command[] = workspaces.map((workspace) => ({
      id: `shell:open-workspace:${workspace.id}`,
      group: "Workspaces",
      label: `Open ${workspace.name}`,
      icon: getWorkspaceIcon(workspace),
      keywords: [workspace.projectPath],
      run: () => void select(workspace.id),
    }));

    commands.push({
      id: "shell:import-workspace",
      group: "Workspaces",
      label: "Import workspace…",
      icon: Upload,
      keywords: ["import", "open file", ".piettro", "share"],
      run: () => {
        void pickImportFile().then((picked) => {
          if (picked) setImportPending(picked);
        });
      },
    });

    const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? null;
    if (activeWorkspace) {
      commands.push({
        id: `shell:export-workspace:${activeWorkspace.id}`,
        group: "Workspaces",
        label: `Export ${activeWorkspace.name}…`,
        icon: Download,
        keywords: ["export", "save file", ".piettro", "share"],
        run: () => void exportOne(activeWorkspace),
      });
    }

    const map = new Map<string, Command[]>();
    for (const command of commands) {
      const list = map.get(command.group) ?? [];
      list.push(command);
      map.set(command.group, list);
    }
    return [...map.entries()];
  }, [workspaces, activeId, select, exportOne, pickImportFile]);

  const run = (command: Command) => {
    setOpen(false);
    command.run();
  };

  useKeyboardShortcut(
    [
      { meta: true, key: "k" },
      { ctrl: true, key: "k" },
    ],
    () => setOpen((prev) => !prev),
  );

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent
          className="top-1/3 translate-y-0 overflow-hidden p-0 sm:max-w-lg"
          showCloseButton={false}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Command Palette</DialogTitle>
            <DialogDescription>Search for a command to run…</DialogDescription>
          </DialogHeader>
          <CommandRoot>
            <CommandInput placeholder="Search commands…" />
            <CommandList>
              <CommandEmpty>No results.</CommandEmpty>
              {groups.map(([group, list]) => (
                <CommandGroup key={group} heading={group}>
                  {list.map((command) => (
                    <CommandItem
                      key={command.id}
                      value={command.id}
                      keywords={[command.label, command.group, ...(command.keywords ?? [])]}
                      onSelect={() => run(command)}
                    >
                      <command.icon />
                      <span>{command.label}</span>
                      {command.shortcut && <CommandShortcut>{command.shortcut}</CommandShortcut>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </CommandRoot>
        </DialogContent>
      </Dialog>
      <ImportWorkspaceDialog
        pending={importPending}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setImportPending(null);
        }}
      />
    </>
  );
}
