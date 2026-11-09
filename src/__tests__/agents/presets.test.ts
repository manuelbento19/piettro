import {
  createAgentPreset,
  loadAgentPresets,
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
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  listPresets: vi.fn(),
  createPreset: vi.fn(),
  updatePreset: vi.fn(),
  deletePreset: vi.fn(),
}));

vi.mock("@/services/agent", () => ({ agentService: services }));

function createStore(initial: Partial<AgentsState> = {}) {
  let state: AgentsState = { ...AGENTS_INITIAL, presets: [], ...initial };
  const setState: AgentsSetState = (data) => {
    state = typeof data === "function" ? data(state) : data;
  };
  return { get: () => state, setState };
}

const input = { name: "Fast coder", provider: "opencode", config: { model: "model" } };

const preset: AgentPreset = {
  id: "preset-1",
  name: "Fast coder",
  provider: "opencode",
  config: { model: "model" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("agent presets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads presets from the backend", async () => {
    services.listPresets.mockResolvedValue([preset]);
    const store = createStore();

    await loadAgentPresets(store.setState);

    expect(services.listPresets).toHaveBeenCalledOnce();
    expect(store.get().presets).toEqual([preset]);
  });

  it("creates a preset through the backend", async () => {
    services.createPreset.mockResolvedValue(preset);
    const store = createStore();

    const created = await createAgentPreset(store.setState, input);

    expect(services.createPreset).toHaveBeenCalledWith(input);
    expect(created).toEqual(preset);
    expect(store.get().presets).toEqual([preset]);
  });

  it("updates an existing preset through the backend", async () => {
    const renamed = { ...preset, name: "Slower coder" };
    services.updatePreset.mockResolvedValue(renamed);
    const store = createStore({ presets: [preset] });

    await updateAgentPreset(store.setState, preset.id, { ...input, name: "Slower coder" });

    expect(services.updatePreset).toHaveBeenCalledWith({
      id: preset.id,
      ...input,
      name: "Slower coder",
    });
    expect(store.get().presets[0].name).toBe("Slower coder");
  });

  it("removes a preset through the backend", async () => {
    services.deletePreset.mockResolvedValue(undefined);
    const store = createStore({ presets: [preset] });

    await removeAgentPreset(store.setState, preset.id);

    expect(services.deletePreset).toHaveBeenCalledWith(preset.id);
    expect(store.get().presets).toEqual([]);
  });

  it("leaves the store untouched when persistence fails", async () => {
    services.createPreset.mockRejectedValue(new Error("db is locked"));
    const store = createStore();

    await expect(createAgentPreset(store.setState, input)).rejects.toThrow("db is locked");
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
  it("knows which providers consume config", () => {
    expect(providerConsumesConfig("opencode")).toBe(true);
    expect(providerConsumesConfig("claude")).toBe(false);
  });

  it("checks whether a preset applies to a provider", () => {
    const reviewer: AgentPreset = { ...preset, provider: "claude", config: {} };
    expect(presetAppliesTo(reviewer, "claude")).toBe(true);
    expect(presetAppliesTo(reviewer, "opencode")).toBe(true);
    expect(presetAppliesTo(reviewer, "codex")).toBe(false);
  });

  it("summarizes a session", () => {
    expect(sessionSummary({ provider: null }, MOCK_PROVIDERS, [])).toBe("Shell");
    expect(
      sessionSummary(
        { provider: "opencode", presetId: "preset-1", roleName: "Reviewer" },
        MOCK_PROVIDERS,
        [{ ...preset, id: "preset-1", name: "Reviewer" }],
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
