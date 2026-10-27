import { Hexagon, Plus } from "lucide-react";
import { Outlet } from "react-router-dom";

import { ShellHeader } from "@/components/layouts/header";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { CreateWorkspaceDialog } from "@/components/drawers/workspace/create";
import type { WorkspaceOutletContext } from "@/hooks/use-workspace-outlet";
import { useWorkspacesStore } from "@/stores/workspaces";
import { AppSidebar } from "@/components/layouts/sidebar";

export function AppShell() {
  const { workspaces, activeId } = useWorkspacesStore((state) => state);
  const activeWorkspace = workspaces.find((w) => w.id === activeId) ?? null;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <ShellHeader workspace={activeWorkspace} />
        <div className="relative flex min-h-0 flex-1">
          {activeWorkspace ? (
            <Outlet context={{ workspace: activeWorkspace } satisfies WorkspaceOutletContext} />
          ) : (
            <EmptyState />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border bg-muted">
        <Hexagon className="size-6 text-primary" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Create or select a workspace to begin.</p>
        <p className="text-xs text-muted-foreground">
          Terminals and agents run in the workspace directory.
        </p>
      </div>
      <CreateWorkspaceDialog>
        <Button>
          <Plus /> New workspace
        </Button>
      </CreateWorkspaceDialog>
    </div>
  );
}
