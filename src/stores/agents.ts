import type { AgentPreset, PromptEntry, ProviderInfo } from "@/types/agent";
import { create } from "@bentoo/state-man";

export interface AgentsState {
  providers: ProviderInfo[];
  presets: AgentPreset[];
  prompts: PromptEntry[];
  refreshing: boolean;
}

export const AGENTS_INITIAL: AgentsState = {
  providers: [],
  presets: [],
  prompts: [],
  refreshing: false,
};

export const useAgentsStore = create(AGENTS_INITIAL);

export type AgentsSetState = (data: AgentsState | ((prev?: AgentsState) => AgentsState)) => void;
