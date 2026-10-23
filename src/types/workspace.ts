export type WorkspaceIcon =
  "folder" | "code" | "globe" | "rocket" | "flask-conical" | "book-open" | "terminal" | "layers";

export type WorkspaceColor =
  "cobalt" | "violet" | "emerald" | "teal" | "amber" | "rose" | "sky" | "slate";

export interface Workspace {
  id: string;
  name: string;
  projectPath: string;
  icon: WorkspaceIcon | null;
  color: WorkspaceColor | null;
}
