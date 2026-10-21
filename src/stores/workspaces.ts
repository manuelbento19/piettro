import { Workspace } from "@/types/workspace";
import { create } from "@bentoo/state-man";

interface WorkspacesState {
  workspaces: Workspace[];
  activeId: string | null;
}

const initial: WorkspacesState = {
  workspaces: [
    { id: "ws-piettro", name: "piettro", projectPath: "~/Projects/Hobby/piettro" },
    { id: "ws-opensource", name: "opensource", projectPath: "~/Projects/Hobby/opensource" },
    { id: "ws-scratch", name: "scratchpad", projectPath: "~/scratchpad" },
  ],
  activeId: "ws-piettro",
};

/** Workspace list and the currently open workspace. Mock, not persisted. */
export const useWorkspacesStore = create(initial);
