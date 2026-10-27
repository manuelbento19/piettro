import { Workspace } from "@/types/workspace";
import { create, persist } from "@bentoo/state-man";

export interface WorkspacesState {
  workspaces: Workspace[];
  activeId: string | null;
}

const now = new Date().toISOString();

const initial: WorkspacesState = {
  workspaces: [
    {
      id: "ws-piettro",
      name: "piettro",
      projectPath: "~/Projects/Hobby/piettro",
      icon: "layers",
      color: "cobalt",
      viewportX: 0,
      viewportY: 0,
      viewportZoom: 1,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    },
    {
      id: "ws-opensource",
      name: "opensource",
      projectPath: "~/Projects/Hobby/opensource",
      icon: "code",
      color: "emerald",
      viewportX: 0,
      viewportY: 0,
      viewportZoom: 1,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    },
    {
      id: "ws-scratch",
      name: "scratchpad",
      projectPath: "~/scratchpad",
      icon: "terminal",
      color: "amber",
      viewportX: 0,
      viewportY: 0,
      viewportZoom: 1,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    },
  ],
  activeId: "ws-piettro",
};

export const useWorkspacesStore = create(persist({ name: "piettro-workspaces", data: initial }));

export type WorkspacesSetState = (
  data: WorkspacesState | ((prev?: WorkspacesState) => WorkspacesState),
) => void;
