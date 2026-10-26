import { useLocation } from "react-router-dom";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace | null;
};

function sectionLabel(pathname: string): string {
  if (pathname === "/notes" || pathname.startsWith("/notes/")) return "Notes";
  return "Canvas";
}

export function ShellHeader({ workspace }: Props) {
  const { pathname } = useLocation();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger />
      <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {workspace ? (
          <>
            <span className="truncate font-medium" title={workspace.projectPath}>
              {workspace.name}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">{sectionLabel(pathname)}</span>
          </>
        ) : (
          <span className="text-muted-foreground">Piettro</span>
        )}
      </div>
    </header>
  );
}
