import { Suspense } from "react";
import { CircleAlert, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { cn } from "cn";

import { PiettroIcon } from "@/components/brand/piettro-icon";
import { ControlBridge } from "@/components/layouts/control-bridge";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { CreateWorkspaceDialog } from "@/components/drawers/workspace/create";
import type { WorkspaceOutletContext } from "@/hooks/workspace/use-workspace-outlet";
import { useAnalytics } from "@/hooks/use-analytics";
import { useUpdater } from "@/hooks/use-updater";
import { usePromptVault } from "@/hooks/agent/use-prompt-vault";
import { useWorkspaces } from "@/hooks/workspace/use-workspaces";
import { AppSidebar } from "@/components/layouts/sidebar";

export function AppShell() {
  useAnalytics();
  useUpdater();
  usePromptVault();
  const { workspaces, activeId, loading, error, retry } = useWorkspaces();
  const activeWorkspace = workspaces.find((w) => w.id === activeId) ?? null;
  const { pathname } = useLocation();
  const onCanvas = pathname.startsWith("/canvas");

  return (
    <SidebarProvider className={cn("space-backdrop", onCanvas && "space-backdrop--plain")}>
      <ControlBridge workspaceId={activeId} />
      <AppSidebar />
      <SidebarInset className="bg-transparent p-2">
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={retry} />
          ) : activeWorkspace ? (
            <Suspense fallback={<RouteLoading />}>
              <Outlet context={{ workspace: activeWorkspace } satisfies WorkspaceOutletContext} />
            </Suspense>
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
      <PiettroIcon className="size-14" />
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

function LoadingState() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
      <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Loading workspaces...</p>
    </div>
  );
}

function RouteLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border border-destructive/40 bg-destructive/10">
        <CircleAlert className="size-6 text-destructive" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium">Could not load workspaces.</p>
        <p className="text-xs text-muted-foreground">{message}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        <RefreshCw /> Try again
      </Button>
    </div>
  );
}
