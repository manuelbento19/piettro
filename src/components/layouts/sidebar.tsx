import {
  FileText,
  FolderTree,
  Globe,
  Hexagon,
  Plus,
  RefreshCw,
  Search,
  Workflow,
} from "lucide-react";

import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useWorkspacesStore } from "@/stores/workspaces";
import { ModeToggle } from "@/components/theme/mode-toggle";
import { CommandPalette } from "@/components/command-palette";
import { selectWorkspace } from "@/actions/workspace";
import { CreateWorkspaceDialog } from "@/components/drawers/workspace/create";
import { getWorkspaceColorHex, getWorkspaceIcon } from "@/lib/workspace";

const NAV_ITEMS = [
  { icon: Workflow, label: "Canvas", active: true, disabled: false },
  { icon: FileText, label: "Notes", active: false, disabled: true },
  { icon: Globe, label: "Portals", active: false, disabled: true },
  { icon: FolderTree, label: "Files", active: false, disabled: true },
] as const;

export function AppSidebar() {
  const { state, setState } = useWorkspacesStore();
  const { workspaces, activeId } = state;

  return (
    <Sidebar collapsible="offcanvas" variant="floating">
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <span className="flex aspect-square size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Hexagon className="size-4 fill-current" />
                </span>
                <span className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Piettro</span>
                  <span className="truncate text-xs text-muted-foreground">Personal</span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <ModeToggle />
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <CommandPalette>
              <SidebarMenuButton tooltip="Search">
                <Search />
                <span>Search…</span>
                <Kbd className="ml-auto">⌘K</Kbd>
              </SidebarMenuButton>
            </CommandPalette>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map(({ icon: Icon, label, active, disabled }) => (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton
                    isActive={active}
                    disabled={disabled}
                    tooltip={label}
                    className="disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Workspaces</SidebarGroupLabel>
          <CreateWorkspaceDialog>
            <SidebarGroupAction title="New workspace">
              <Plus />
              <span className="sr-only">New workspace</span>
            </SidebarGroupAction>
          </CreateWorkspaceDialog>
          <SidebarGroupContent>
            <SidebarMenu>
              {workspaces.map((workspace) => {
                const Icon = getWorkspaceIcon(workspace);
                const hex = getWorkspaceColorHex(workspace);
                return (
                  <SidebarMenuItem key={workspace.id}>
                    <SidebarMenuButton
                      isActive={workspace.id === activeId}
                      tooltip={workspace.projectPath}
                      onClick={() => selectWorkspace(setState, workspace.id)}
                    >
                      <span
                        className="flex size-5 shrink-0 items-center justify-center rounded-md"
                        style={{ backgroundColor: `${hex}22`, color: hex }}
                      >
                        <Icon className="size-3" />
                      </span>
                      <span>{workspace.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Providers</SidebarGroupLabel>
          <SidebarGroupAction
            title="Refresh providers (coming soon)"
            disabled
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            <RefreshCw />
            <span className="sr-only">Refresh providers</span>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="OpenCode">
                  <span className="flex size-[7px] items-center">
                    <span className="size-[7px] rounded-full bg-primary" />
                  </span>
                  <span>OpenCode</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                    v1.0.0
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Docs (coming soon)"
              disabled
              className="disabled:pointer-events-none disabled:opacity-50"
            >
              <Globe />
              <span>Documentation</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <Separator />
        <span className="px-2 text-[11px] text-muted-foreground">Piettro · v0.1.0</span>
      </SidebarFooter>
    </Sidebar>
  );
}
