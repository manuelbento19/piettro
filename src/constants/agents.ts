import { Bot, Code, Orbit, SquareTerminal, type LucideIcon } from "lucide-react";

import type { AgentPreset, ProviderInfo } from "@/types/agent";

export const AGENT_ICON_COMPONENTS: Record<string, LucideIcon> = {
  opencode: SquareTerminal,
  claude: Bot,
  antigravity: Orbit,
  codex: Code,
};

export const MOCK_PROVIDERS: ProviderInfo[] = [
  {
    id: "opencode",
    displayName: "OpenCode",
    command: "opencode",
    installed: true,
    version: "1.0.0",
    installHint: "Install with: npm i -g opencode-ai",
    capabilities: { interactivePty: true, structuredMessages: true, resume: true },
  },
  {
    id: "claude",
    displayName: "Claude",
    command: "claude",
    installed: true,
    version: "2.1.4",
    installHint: "Install with: npm i -g @anthropic-ai/claude-code",
    capabilities: { interactivePty: true, structuredMessages: false, resume: true },
  },
  {
    id: "antigravity",
    displayName: "Antigravity",
    command: "agy",
    installed: false,
    version: null,
    installHint: "Install the Antigravity CLI from its release page.",
    capabilities: { interactivePty: true, structuredMessages: false, resume: false },
  },
  {
    id: "codex",
    displayName: "Codex",
    command: "codex",
    installed: false,
    version: null,
    installHint: "Install with: npm i -g @openai/codex",
    capabilities: { interactivePty: false, structuredMessages: true, resume: true },
  },
];

const CREATED_AT = "2026-01-01T00:00:00.000Z";

export const MOCK_PRESETS: AgentPreset[] = [
  {
    id: "preset-fast-coder",
    name: "Fast coder",
    provider: "opencode",
    config: { model: "anthropic/claude-haiku-4", agent: "build" },
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  },
  {
    id: "preset-reviewer",
    name: "Reviewer",
    provider: "claude",
    config: {},
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  },
];
