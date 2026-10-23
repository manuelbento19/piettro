import { Workspace } from "@/types/workspace";
import { create, persist } from "@bentoo/state-man";

export interface WorkspacesState {
  workspaces: Workspace[];
  activeId: string | null;
}

const initial: WorkspacesState = {
  workspaces: [
    {
      id: "ws-piettro",
      name: "piettro",
      projectPath: "~/Projects/Hobby/piettro",
      icon: "layers",
      color: "cobalt",
    },
    {
      id: "ws-opensource",
      name: "opensource",
      projectPath: "~/Projects/Hobby/opensource",
      icon: "code",
      color: "emerald",
    },
    {
      id: "ws-scratch",
      name: "scratchpad",
      projectPath: "~/scratchpad",
      icon: "terminal",
      color: "amber",
    },
  ],
  activeId: "ws-piettro",
};

export const useWorkspacesStore = create(persist({ name: "piettro-workspaces", data: initial }));

export type WorkspacesSetState = (
  data: WorkspacesState | ((prev?: WorkspacesState) => WorkspacesState),
) => void;
