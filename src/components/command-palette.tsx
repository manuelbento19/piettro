import { useMemo, useState, type ReactNode } from "react";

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
import { useKeyboardShortcut } from "@/hooks/use-keyboard";
import { useWorkspacesStore } from "@/stores/workspaces";
import type { Command } from "@/types/command";
import { getWorkspaceIcon } from "@/lib/workspace";

interface CommandPaletteProps {
  children: ReactNode;
}

export function CommandPalette({ children }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const {
    state: { workspaces },
    setState: setWorkspaces,
  } = useWorkspacesStore();

  const groups = useMemo(() => {
    const commands: Command[] = workspaces.map((workspace) => ({
      id: `shell:open-workspace:${workspace.id}`,
      group: "Workspaces",
      label: `Open ${workspace.name}`,
      icon: getWorkspaceIcon(workspace),
      keywords: [workspace.projectPath],
      run: () => setWorkspaces((prev) => ({ ...prev!, activeId: workspace.id })),
    }));

    const map = new Map<string, Command[]>();
    for (const command of commands) {
      const list = map.get(command.group) ?? [];
      list.push(command);
      map.set(command.group, list);
    }
    return [...map.entries()];
  }, [workspaces, setWorkspaces]);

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
  );
}
