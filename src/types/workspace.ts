export type WorkspaceIcon =
  "folder" | "code" | "globe" | "rocket" | "flask-conical" | "book-open" | "terminal" | "layers";

export type WorkspaceColor =
  "cobalt" | "violet" | "emerald" | "teal" | "amber" | "rose" | "sky" | "slate";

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

interface WorkspaceFileCounts {
  nodes: number;
  notes: number;
  agents: number;
  terminals: number;
  browsers: number;
  edges: number;
  presets: number;
  prompts: number;
}

export interface WorkspaceFilePreview {
  name: string;
  icon: WorkspaceIcon | null;
  color: WorkspaceColor | null;
  projectPath: string;
  exportedAt: string;
  appVersion: string;
  counts: WorkspaceFileCounts;
}

export interface PendingWorkspaceImport {
  path: string;
  preview: WorkspaceFilePreview;
}
