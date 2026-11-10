import type { Workspace } from "@/types/workspace";
import { create } from "@bentoo/state-man";

export interface WorkspacesState {
  workspaces: Workspace[];
  activeId: string | null;
}

export const WORKSPACES_INITIAL: WorkspacesState = {
  workspaces: [],
  activeId: null,
};

export const useWorkspacesStore = create(WORKSPACES_INITIAL);

export type WorkspacesSetState = (
  data: WorkspacesState | ((prev?: WorkspacesState) => WorkspacesState),
) => void;
