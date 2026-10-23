import { z } from "zod";

import { WORKSPACE_COLOR_CHOICES, WORKSPACE_ICON_CHOICES } from "@/constants/workspace";

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  projectPath: z.string().trim().min(1, "Folder path is required."),
  icon: z.enum(WORKSPACE_ICON_CHOICES),
  color: z.enum(WORKSPACE_COLOR_CHOICES),
});

export type CreateWorkspaceValues = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = createWorkspaceSchema.omit({ projectPath: true });

export type UpdateWorkspaceValues = z.infer<typeof updateWorkspaceSchema>;
