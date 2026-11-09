import { z } from "zod";

import { DEFAULT_PROVIDER_ID } from "@/constants/agents";

export const agentPresetSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  provider: z.string().min(1, "Choose a provider."),
  model: z.string().trim().optional(),
  agent: z.string().trim().optional(),
});

export type AgentPresetValues = z.infer<typeof agentPresetSchema>;

export const agentPresetDefaults: AgentPresetValues = {
  name: "",
  provider: DEFAULT_PROVIDER_ID,
  model: "",
  agent: "",
};
