import type { Workspace } from "@/types/workspace";
import { create } from "@bentoo/state-man";

export interface WorkspacesState {
  workspaces: Workspace[];
  activeId: string | null;
}

const WORKSPACES_INITIAL: WorkspacesState = {
  workspaces: [],
  activeId: null,
};

export const useWorkspacesStore = create(WORKSPACES_INITIAL);
