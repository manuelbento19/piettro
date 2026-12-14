import { useOutletContext } from "react-router-dom";

import type { Workspace } from "@/types/workspace";

export type WorkspaceOutletContext = {
  workspace: Workspace;
};

export function useWorkspaceOutlet() {
  return useOutletContext<WorkspaceOutletContext>();
}
