import {
  AntigravityIcon,
  ClaudeIcon,
  CodexIcon,
  CopilotIcon,
  OpenCodeIcon,
  type ProviderIconComponent,
} from "@/components/agents/provider-icons";

export const AGENT_ICON_COMPONENTS: Record<string, ProviderIconComponent> = {
  opencode: OpenCodeIcon,
  claude: ClaudeIcon,
  antigravity: AntigravityIcon,
  codex: CodexIcon,
  copilot: CopilotIcon,
};

export const PROVIDER_ICON_COLORS: Record<string, string> = {
  claude: "#D97757",
  antigravity: "#4285F4",
  codex: "#7A9DFF",
  copilot: "#8957E5",
};

export const DEFAULT_PROVIDER_ID = "opencode";

export const AGENT_ROLE_PRESETS = [
  {
    name: "Reviewer",
    instructions:
      "Review the current changes for correctness, security, and clarity. Report issues with file/line references; do not rewrite code unless asked.",
  },
  {
    name: "Coder",
    instructions:
      "Implement the requested change end to end, following the project's existing conventions and patterns. Keep the diff focused.",
  },
  {
    name: "Lead",
    instructions:
      "Plan and decompose the work, make architectural decisions, and coordinate the task end to end. Keep a short plan up to date.",
  },
  {
    name: "Tester",
    instructions:
      "Write and run tests for the recent changes, cover the edge cases, and report failures with a minimal reproduction.",
  },
] as const;
