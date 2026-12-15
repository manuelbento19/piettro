export interface AgentLaunchConfig {
  model?: string;
  agent?: string;
}

export interface AgentPresetInput {
  name: string;
  provider: string;
  config: AgentLaunchConfig;
}

export interface RoleSpec {
  name: string;
  instructions: string;
}

export interface PromptEntry {
  id: string;
  name: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromptInput {
  name: string;
  content: string;
}

interface ProviderCapabilities {
  interactivePty: boolean;
  structuredMessages: boolean;
  resume: boolean;
}

export interface ProviderInfo {
  id: string;
  displayName: string;
  command: string;
  installed: boolean;
  version: string | null;
  installHint: string;
  capabilities: ProviderCapabilities;
}

export interface AgentPreset {
  id: string;
  name: string;
  provider: string;
  config: AgentLaunchConfig;
  createdAt: string;
  updatedAt: string;
}
