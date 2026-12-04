import { DEFAULT_WORKSPACE_COLOR, WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import type { CanvasSnapshot } from "@/types/canvas";

export type CanvasTerminal = CanvasSnapshot["nodes"][number] & {
  type: "terminal" | "agent";
};

export function getTerminals(snapshot: CanvasSnapshot): CanvasTerminal[] {
  return snapshot.nodes.filter(
    (node): node is CanvasTerminal => node.type === "terminal" || node.type === "agent",
  );
}

export function terminalTitle(terminal: CanvasTerminal): string {
  return terminal.data.title?.trim() || (terminal.type === "agent" ? "Agent" : "Terminal");
}

export function terminalIsAgent(terminal: CanvasTerminal): boolean {
  return terminal.type === "agent" || Boolean(terminal.data.provider);
}

export function terminalKindLabel(terminal: CanvasTerminal): string {
  return terminalIsAgent(terminal) ? "Agent" : "Shell";
}

export function terminalSummary(
  terminal: CanvasTerminal,
  providers: ProviderInfo[],
  presets: AgentPreset[],
): string {
  return sessionSummary(terminal.data, providers, presets);
}

export function terminalDescription(
  terminal: CanvasTerminal,
  providers: ProviderInfo[],
  presets: AgentPreset[],
): string {
  if (!terminalIsAgent(terminal)) return "Runs your system shell in this workspace.";
  if (!terminal.data.provider) return "Not configured";
  return terminalSummary(terminal, providers, presets);
}

export function terminalCommand(terminal: CanvasTerminal, providers: ProviderInfo[]): string {
  const provider = terminal.data.provider;
  if (!provider) return terminal.type === "agent" ? "Not configured" : "System default shell";
  return providers.find((candidate) => candidate.id === provider)?.command ?? provider;
}

export function terminalAccentHex(terminal: CanvasTerminal): string {
  return WORKSPACE_COLOR_HEX[terminal.data.accent ?? DEFAULT_WORKSPACE_COLOR];
}
