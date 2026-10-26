import { MOCK_PRESETS, MOCK_PROVIDERS } from "@/constants/agents";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import { create, persist } from "@bentoo/state-man";

export interface AgentsState {
  providers: ProviderInfo[];
  presets: AgentPreset[];
  refreshing: boolean;
}

export const AGENTS_INITIAL: AgentsState = {
  providers: MOCK_PROVIDERS,
  presets: MOCK_PRESETS,
  refreshing: false,
};

export const useAgentsStore = create(persist({ name: "piettro-agents", data: AGENTS_INITIAL }));

export type AgentsSetState = (data: AgentsState | ((prev?: AgentsState) => AgentsState)) => void;
