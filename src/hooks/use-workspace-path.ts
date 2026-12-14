import { createContext, useContext } from "react";

export const WorkspacePathContext = createContext<string | null>(null);

export function useWorkspacePath(): string | undefined {
  return useContext(WorkspacePathContext) ?? undefined;
}
