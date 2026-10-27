export type WorkspaceIcon =
  | "folder"
  | "code"
  | "globe"
  | "rocket"
  | "flask-conical"
  | "book-open"
  | "terminal"
  | "layers";

export type WorkspaceColor =
  | "cobalt"
  | "violet"
  | "emerald"
  | "teal"
  | "amber"
  | "rose"
  | "sky"
  | "slate";

export interface Workspace {
  id: string;
  name: string;
  projectPath: string;
  viewportX: number;
  viewportY: number;
  viewportZoom: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  icon: WorkspaceIcon | null;
  color: WorkspaceColor | null;
}

export interface IpcError {
  code: string;
  message: string;
}
