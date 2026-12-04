import {
  getTerminals,
  terminalAccentHex,
  terminalCommand,
  terminalDescription,
  terminalIsAgent,
  terminalKindLabel,
  terminalSummary,
  terminalTitle,
} from "@/lib/terminals";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import type { CanvasSnapshot } from "@/types/canvas";
import { describe, expect, it } from "vitest";

const provider: ProviderInfo = {
  id: "opencode",
  displayName: "OpenCode",
  command: "opencode",
  installed: true,
  version: "1.0.0",
  installHint: "",
  capabilities: { interactivePty: true, structuredMessages: true, resume: true },
};

const preset: AgentPreset = {
  id: "preset-1",
  name: "Review",
  provider: "opencode",
  config: {},
  createdAt: "",
  updatedAt: "",
};

const snapshot: CanvasSnapshot = {
  nodes: [
    {
      id: "note-1",
      type: "note",
      position: { x: 0, y: 0 },
      data: { title: "Plan" },
    },
    {
      id: "shell-1",
      type: "terminal",
      position: { x: 0, y: 0 },
      data: { title: "Shell", accent: "emerald" },
    },
    {
      id: "agent-1",
      type: "terminal",
      position: { x: 0, y: 0 },
      data: { title: "Reviewer", provider: "opencode", presetId: "preset-1", roleName: "Reviewer" },
    },
    {
      id: "agent-2",
      type: "agent",
      position: { x: 0, y: 0 },
      data: {},
    },
    {
      id: "shell-2",
      type: "terminal",
      position: { x: 0, y: 0 },
      data: { title: "   " },
    },
  ],
  edges: [],
};

describe("terminals", () => {
  it("filters terminal and agent nodes", () => {
    expect(getTerminals(snapshot).map((terminal) => terminal.id)).toEqual([
      "shell-1",
      "agent-1",
      "agent-2",
      "shell-2",
    ]);
  });

  it("falls back to a kind-based title", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalTitle(terminals[0])).toBe("Shell");
    expect(terminalTitle(terminals[2])).toBe("Agent");
    expect(terminalTitle(terminals[3])).toBe("Terminal");
  });

  it("distinguishes agents from shells", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalIsAgent(terminals[0])).toBe(false);
    expect(terminalKindLabel(terminals[0])).toBe("Shell");
    expect(terminalIsAgent(terminals[1])).toBe(true);
    expect(terminalKindLabel(terminals[1])).toBe("Agent");
    expect(terminalIsAgent(terminals[2])).toBe(true);
  });

  it("summarizes the session", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalSummary(terminals[0], [provider], [preset])).toBe("Shell");
    expect(terminalSummary(terminals[1], [provider], [preset])).toBe(
      "OpenCode · Review · Reviewer",
    );
    expect(terminalSummary(terminals[1], [], [])).toBe("opencode · Reviewer");
  });

  it("describes configured and unconfigured sessions", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalDescription(terminals[0], [provider], [preset])).toBe(
      "Runs your system shell in this workspace.",
    );
    expect(terminalDescription(terminals[1], [provider], [preset])).toBe(
      "OpenCode · Review · Reviewer",
    );
    expect(terminalDescription(terminals[2], [provider], [preset])).toBe("Not configured");
  });

  it("resolves the command", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalCommand(terminals[0], [provider])).toBe("System default shell");
    expect(terminalCommand(terminals[1], [provider])).toBe("opencode");
    expect(terminalCommand(terminals[1], [])).toBe("opencode");
    expect(terminalCommand(terminals[2], [provider])).toBe("Not configured");
  });

  it("resolves the accent color", () => {
    const terminals = getTerminals(snapshot);
    expect(terminalAccentHex(terminals[0])).toBe("#34d399");
    expect(terminalAccentHex(terminals[1])).toBe("#5b8cff");
  });
});
