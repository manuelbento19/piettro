import {
  createAgentPreset,
  loadAgentPresets,
  loadProviders,
  refreshProviders,
  removeAgentPreset,
  updateAgentPreset,
} from "@/actions/agents";
import {
  getAgentIcon,
  getProviderName,
  presetAppliesTo,
  providerConsumesConfig,
  roleFromData,
  sessionSummary,
} from "@/lib/agents";
import { AGENTS_INITIAL, type AgentsSetState, type AgentsState } from "@/stores/agents";
import type { AgentPreset, ProviderInfo } from "@/types/agent";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  listProviders: vi.fn(),
  listPresets: vi.fn(),
  createPreset: vi.fn(),
  updatePreset: vi.fn(),
  deletePreset: vi.fn(),
}));

vi.mock("@/services/agent", () => services);

function createStore(initial: Partial<AgentsState> = {}) {
  let state: AgentsState = { ...AGENTS_INITIAL, providers: [], presets: [], ...initial };
  const setState: AgentsSetState = (data) => {
    state = typeof data === "function" ? data(state) : data;
  };
  return { get: () => state, setState };
}

const providers: ProviderInfo[] = [
  {
    id: "opencode",
    displayName: "OpenCode",
    command: "opencode",
    installed: true,
    version: "1.0.0",
    installHint: "",
    capabilities: { interactivePty: true, structuredMessages: false, resume: false },
  },
  {
    id: "claude",
    displayName: "Claude Code",
    command: "claude",
    installed: false,
    version: null,
    installHint: "Install Claude Code",
    capabilities: { interactivePty: true, structuredMessages: false, resume: false },
  },
];

const input = { name: "Fast coder", provider: "opencode", config: { model: "model" } };

const preset: AgentPreset = {
  id: "preset-1",
  name: "Fast coder",
  provider: "opencode",
  config: { model: "model" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("agent providers", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("loads providers from the backend", async () => {
    services.listProviders.mockResolvedValue(providers);
    const store = createStore();

    await loadProviders(store.setState);

    expect(services.listProviders).toHaveBeenCalledOnce();
    expect(store.get().providers).toEqual(providers);
  });

  it("toggles refreshing while detecting providers", async () => {
    let resolveDetection!: (value: ProviderInfo[]) => void;
    services.listProviders.mockReturnValue(
      new Promise((resolve) => {
        resolveDetection = resolve;
      }),
    );
    const store = createStore();

    const refresh = refreshProviders(store.setState);
    expect(store.get().refreshing).toBe(true);

    resolveDetection(providers);
    await refresh;

    expect(store.get().refreshing).toBe(false);
    expect(store.get().providers).toEqual(providers);
  });

  it("clears refreshing when detection fails", async () => {
    services.listProviders.mockRejectedValue(new Error("detection failed"));
    const store = createStore();

    await expect(refreshProviders(store.setState)).rejects.toThrow("detection failed");
    expect(store.get().refreshing).toBe(false);
  });
});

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
});

describe("agent helpers", () => {
  it("knows which providers consume config", () => {
    expect(providerConsumesConfig("opencode")).toBe(true);
    expect(providerConsumesConfig("copilot")).toBe(true);
    expect(providerConsumesConfig("claude")).toBe(false);
  });

  it("checks whether a preset applies to a provider", () => {
    const reviewer: AgentPreset = { ...preset, provider: "claude", config: {} };
    expect(presetAppliesTo(reviewer, "claude")).toBe(true);
    expect(presetAppliesTo(reviewer, "opencode")).toBe(true);
    expect(presetAppliesTo(reviewer, "copilot")).toBe(true);
    expect(presetAppliesTo(reviewer, "codex")).toBe(false);
  });

  it("summarizes a session", () => {
    expect(sessionSummary({ provider: null }, providers, [])).toBe("Shell");
    expect(
      sessionSummary(
        { provider: "opencode", presetId: "preset-1", roleName: "Reviewer" },
        providers,
        [{ ...preset, id: "preset-1", name: "Reviewer" }],
      ),
    ).toBe("OpenCode · Reviewer · Reviewer");
  });

  it("captures a role only when instructions exist", () => {
    expect(roleFromData({ roleName: "Reviewer" })).toBeUndefined();
    expect(roleFromData({ roleName: "Reviewer", roleText: "  Review.  " })).toEqual({
      name: "Reviewer",
      instructions: "Review.",
    });
    expect(roleFromData({ roleText: "  Review.  " })).toEqual({
      name: "",
      instructions: "Review.",
    });
  });

  it("resolves provider names and icons", () => {
    expect(getProviderName(providers, "opencode")).toBe("OpenCode");
    expect(getProviderName(providers, "missing")).toBe("missing");
    expect(getAgentIcon("opencode")).toBeTruthy();
    expect(getAgentIcon("copilot")).toBeTruthy();
    expect(getAgentIcon(null)).toBeTruthy();
  });
});
