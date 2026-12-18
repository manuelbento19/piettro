import { useState } from "react";
import {
  FileText,
  FolderTree,
  GitBranch,
  Globe,
  type LucideIcon,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  SquareTerminal,
  Upload,
  Workflow,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "cn";

import { PiettroIcon } from "@/components/brand/piettro-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { CreatePresetDialog } from "@/components/drawers/preset/create";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { PresetRow } from "@/components/layouts/sidebar/partials/preset-row";
import { ProviderRow } from "@/components/layouts/sidebar/partials/provider-row";
import { CommandPalette } from "@/components/command-palette";
import { CreateWorkspaceDialog } from "@/components/drawers/workspace/create";
import { ImportWorkspaceDialog } from "@/components/drawers/workspace/import";
import { WorkspaceRow } from "@/components/layouts/sidebar/partials/workspace-row";
import { ModeToggle } from "@/components/theme/mode-toggle";
import { useAgentPresets } from "@/hooks/agent/use-agent-presets";
import { useAgentProviders } from "@/hooks/agent/use-agent-providers";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import { runAction } from "@/lib/run-action";
import type { PendingWorkspaceImport } from "@/types/workspace";

const DOCS_URL = "https://github.com/manuelbento19/piettro#readme";

const GROUP_LABEL =
  "text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/70";

const ACTIVE_ROW =
  "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-foreground data-[active=true]:font-medium";

const ROW = "text-sidebar-foreground/75 hover:text-sidebar-foreground";

type NavItem = {
  icon: LucideIcon;
  label: string;
  to: string | null;
};

const NAV_ITEMS: NavItem[] = [
  { icon: Workflow, label: "Canvas", to: "/canvas" },
  { icon: SquareTerminal, label: "Terminals", to: "/terminals" },
  { icon: FileText, label: "Notes", to: "/notes" },
  { icon: GitBranch, label: "Repository", to: "/repository" },
  { icon: Globe, label: "Portals", to: null },
  { icon: FolderTree, label: "Files", to: null },
];

export function AppSidebar() {
  const { workspaces, activeId, pickImportFile } = useWorkspaces();
  const { presets } = useAgentPresets();
  const { providers, refreshing, refresh } = useAgentProviders();
  const { pathname } = useLocation();
  const [createOpen, setCreateOpen] = useState(false);
  const [importPending, setImportPending] = useState<PendingWorkspaceImport | null>(null);

  const handleRefreshProviders = () => runAction(() => refresh(), "Providers refreshed");

  const startImport = async () => {
    const picked = await pickImportFile();
    if (picked) setImportPending(picked);
  };

  return (
    <Sidebar collapsible="icon" variant="floating">
      <SidebarHeader className="gap-3">
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1">
          <SidebarMenu className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:items-center">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                className="gap-2.5 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <PiettroIcon className="size-8 shrink-0 drop-shadow-[0_0_14px_rgba(91,140,255,0.2)]" />
                <span className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate text-sm font-semibold tracking-tight">Piettro</span>
                  <span className="truncate text-[11px] text-sidebar-foreground/70">Studio</span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <div className="flex items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center">
            <SidebarTrigger />
            <ModeToggle />
          </div>
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <CommandPalette>
              <SidebarMenuButton
                tooltip="Search"
                className="border border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Search />
                <span>Search…</span>
                <Kbd className="ml-auto border border-border/70 bg-transparent group-data-[collapsible=icon]:hidden">
                  ⌘K
                </Kbd>
              </SidebarMenuButton>
            </CommandPalette>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map(({ icon: Icon, label, to }) => {
                const disabled = !to || !activeId;

                if (disabled || !to) {
                  return (
                    <SidebarMenuItem key={label}>
                      <SidebarMenuButton
                        disabled
                        tooltip={label}
                        className="disabled:pointer-events-none disabled:opacity-40"
                      >
                        <Icon />
                        <span>{label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }

                const isActive = pathname === to || pathname.startsWith(`${to}/`);

                return (
                  <SidebarMenuItem key={label}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={label}
                      className={cn(ROW, ACTIVE_ROW)}
                    >
                      <NavLink to={to}>
                        <Icon />
                        <span>{label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className={GROUP_LABEL}>Workspaces</SidebarGroupLabel>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarGroupAction title="Workspace actions" aria-label="Workspace actions">
                <Plus />
              </SidebarGroupAction>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="start" className="w-48">
              <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
                <Plus />
                New workspace
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void startImport()}>
                <Upload />
                Import workspace…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <SidebarGroupContent>
            <SidebarMenu>
              {workspaces.map((workspace) => (
                <WorkspaceRow
                  key={workspace.id}
                  workspace={workspace}
                  active={workspace.id === activeId}
                />
              ))}
              {workspaces.length === 0 && (
                <SidebarMenuItem>
                  <SidebarMenuButton onClick={() => void startImport()} className={ROW}>
                    <Upload />
                    <span>Import workspace</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className={GROUP_LABEL}>Presets</SidebarGroupLabel>
          <CreatePresetDialog>
            <SidebarGroupAction title="New preset">
              <Plus />
              <span className="sr-only">New preset</span>
            </SidebarGroupAction>
          </CreatePresetDialog>
          <SidebarGroupContent>
            <SidebarMenu>
              {presets.map((preset) => (
                <PresetRow key={preset.id} preset={preset} />
              ))}
              {presets.length === 0 && (
                <SidebarMenuItem>
                  <CreatePresetDialog>
                    <SidebarMenuButton className={ROW}>
                      <Plus />
                      <span>New preset</span>
                    </SidebarMenuButton>
                  </CreatePresetDialog>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className={GROUP_LABEL}>Providers</SidebarGroupLabel>
          <SidebarGroupAction
            title="Refresh providers"
            onClick={() => void handleRefreshProviders()}
            disabled={refreshing}
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            <RefreshCw className={cn(refreshing && "animate-spin")} />
            <span className="sr-only">Refresh providers</span>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {providers.map((provider) => (
                <ProviderRow key={provider.id} provider={provider} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SettingsDialog>
              <SidebarMenuButton tooltip="Settings" className={ROW}>
                <Settings2 />
                <span>Settings</span>
              </SidebarMenuButton>
            </SettingsDialog>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Documentation" className={ROW}>
              <a href={DOCS_URL} target="_blank" rel="noopener noreferrer">
                <Globe />
                <span>Documentation</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <Separator />
        <span className="px-2 font-mono text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
          Piettro · v{__APP_VERSION__}
        </span>
      </SidebarFooter>
      <SidebarRail />
      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ImportWorkspaceDialog
        pending={importPending}
        onOpenChange={(open) => {
          if (!open) setImportPending(null);
        }}
      />
    </Sidebar>
  );
}
