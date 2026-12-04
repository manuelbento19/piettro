import { z } from "zod";

import { DEFAULT_PROVIDER_ID } from "@/constants/agents";
import type { AgentPresetInput } from "@/types/agent";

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

export function agentPresetInput(values: AgentPresetValues): AgentPresetInput {
  return {
    name: values.name.trim(),
    provider: values.provider,
    config: {
      ...(values.model?.trim() ? { model: values.model.trim() } : {}),
      ...(values.agent?.trim() ? { agent: values.agent.trim() } : {}),
    },
  };
}
