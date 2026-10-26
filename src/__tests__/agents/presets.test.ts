import {
  createAgentPreset,
  refreshProviders,
  removeAgentPreset,
  updateAgentPreset,
} from "@/actions/agents";
import { MOCK_PROVIDERS } from "@/constants/agents";
import {
  getAgentIcon,
  getProviderName,
  presetAppliesTo,
  providerConsumesConfig,
  sessionSummary,
} from "@/lib/agents";
import { AGENTS_INITIAL, type AgentsSetState, type AgentsState } from "@/stores/agents";
import type { AgentPreset } from "@/types/agent";
import { describe, expect, it, vi } from "vitest";

function createStore() {
  let state: AgentsState = { ...AGENTS_INITIAL, presets: [] };
  const setState: AgentsSetState = (data) => {
    state = typeof data === "function" ? data(state) : data;
  };
  return { get: () => state, setState };
}

const input = { name: "Fast coder", provider: "opencode", config: { model: "model" } };

describe("agent presets", () => {
  it("creates a preset with timestamps", () => {
    const store = createStore();
    const preset = createAgentPreset(store.setState, input);

    expect(store.get().presets).toEqual([preset]);
    expect(preset.name).toBe("Fast coder");
    expect(preset.createdAt).toBe(preset.updatedAt);
  });

  it("updates an existing preset", () => {
    const store = createStore();
    const preset = createAgentPreset(store.setState, input);

    updateAgentPreset(store.setState, preset.id, { ...input, name: "Slower coder" });

    expect(store.get().presets[0].name).toBe("Slower coder");
  });

  it("removes a preset", () => {
    const store = createStore();
    const preset = createAgentPreset(store.setState, input);

    removeAgentPreset(store.setState, preset.id);

    expect(store.get().presets).toEqual([]);
  });

  it("refreshes providers", async () => {
    vi.useFakeTimers();
    const store = createStore();

    const refresh = refreshProviders(store.setState);
    expect(store.get().refreshing).toBe(true);

    await vi.runAllTimersAsync();
    await refresh;

    expect(store.get().refreshing).toBe(false);
    expect(store.get().providers).toEqual(MOCK_PROVIDERS);
    vi.useRealTimers();
  });
});

describe("agent helpers", () => {
  const preset: AgentPreset = {
    id: "preset-1",
    name: "Reviewer",
    provider: "claude",
    config: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  it("knows which providers consume config", () => {
    expect(providerConsumesConfig("opencode")).toBe(true);
    expect(providerConsumesConfig("claude")).toBe(false);
  });

  it("checks whether a preset applies to a provider", () => {
    expect(presetAppliesTo(preset, "claude")).toBe(true);
    expect(presetAppliesTo(preset, "opencode")).toBe(true);
    expect(presetAppliesTo(preset, "codex")).toBe(false);
  });

  it("summarizes a session", () => {
    expect(sessionSummary({ provider: null }, MOCK_PROVIDERS, [])).toBe("Shell");
    expect(
      sessionSummary(
        { provider: "opencode", presetId: "preset-1", roleName: "Reviewer" },
        MOCK_PROVIDERS,
        [{ ...preset, id: "preset-1" }],
      ),
    ).toBe("OpenCode · Reviewer · Reviewer");
  });

  it("resolves provider names and icons", () => {
    expect(getProviderName(MOCK_PROVIDERS, "opencode")).toBe("OpenCode");
    expect(getProviderName(MOCK_PROVIDERS, "missing")).toBe("missing");
    expect(getAgentIcon("opencode")).toBeTruthy();
    expect(getAgentIcon(null)).toBeTruthy();
  });
});
