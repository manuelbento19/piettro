import { createPrompt, loadPrompts, removePrompt, updatePrompt } from "@/actions/agents";
import {
  composeRoleInstructions,
  mergePromptIds,
  resolvePromptEntries,
  roleFromData,
} from "@/lib/agents";
import { MAX_INSTRUCTION_BYTES } from "@/lib/text";
import { promptInput, promptSchema } from "@/schemas/prompt";
import { AGENTS_INITIAL, type AgentsSetState, type AgentsState } from "@/stores/agents";
import type { PromptEntry } from "@/types/agent";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  listPrompts: vi.fn(),
  createPrompt: vi.fn(),
  updatePrompt: vi.fn(),
  deletePrompt: vi.fn(),
}));

vi.mock("@/services/agent", () => services);

function createStore(initial: Partial<AgentsState> = {}) {
  let state: AgentsState = { ...AGENTS_INITIAL, ...initial };
  const setState: AgentsSetState = (data) => {
    state = typeof data === "function" ? data(state) : data;
  };
  return { get: () => state, setState };
}

const prompt: PromptEntry = {
  id: "prompt-1",
  name: "Security",
  content: "Check authentication and input validation.",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const input = {
  name: "Testing",
  content: "Run the test suite and cover edge cases.",
};

describe("prompt vault actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads prompts from the backend", async () => {
    services.listPrompts.mockResolvedValue([prompt]);
    const store = createStore();

    await loadPrompts(store.setState);

    expect(services.listPrompts).toHaveBeenCalledOnce();
    expect(store.get().prompts).toEqual([prompt]);
  });

  it("creates a prompt through the backend", async () => {
    const created = { ...prompt, ...input };
    services.createPrompt.mockResolvedValue(created);
    const store = createStore();

    const result = await createPrompt(store.setState, input);

    expect(services.createPrompt).toHaveBeenCalledWith(input);
    expect(result).toEqual(created);
    expect(store.get().prompts).toEqual([created]);
  });

  it("updates an existing prompt through the backend", async () => {
    const updated = { ...prompt, name: "Security review", content: "Check everything." };
    services.updatePrompt.mockResolvedValue(updated);
    const store = createStore({ prompts: [prompt] });

    await updatePrompt(store.setState, prompt.id, {
      name: updated.name,
      content: updated.content,
    });

    expect(services.updatePrompt).toHaveBeenCalledWith({
      id: prompt.id,
      name: updated.name,
      content: updated.content,
    });
    expect(store.get().prompts).toEqual([updated]);
  });

  it("removes a prompt through the backend", async () => {
    services.deletePrompt.mockResolvedValue(undefined);
    const store = createStore({ prompts: [prompt] });

    await removePrompt(store.setState, prompt.id);

    expect(services.deletePrompt).toHaveBeenCalledWith(prompt.id);
    expect(store.get().prompts).toEqual([]);
  });

  it("leaves the store untouched when persistence fails", async () => {
    services.createPrompt.mockRejectedValue(new Error("db is locked"));
    const store = createStore();

    await expect(createPrompt(store.setState, input)).rejects.toThrow("db is locked");
    expect(store.get().prompts).toEqual([]);
  });
});

describe("prompt composition", () => {
  const security: PromptEntry = prompt;
  const tests: PromptEntry = {
    ...prompt,
    id: "prompt-2",
    name: "Tests",
    content: "Run the test suite.",
  };

  it("merges prompt ids while preserving order and removing duplicates", () => {
    expect(mergePromptIds(undefined, undefined)).toEqual([]);
    expect(mergePromptIds(["a", "b"], ["b", "c", "a", "d"])).toEqual(["a", "b", "c", "d"]);
    expect(mergePromptIds(["stale"], ["tests"])).toEqual(["stale", "tests"]);
  });

  it("resolves selected prompt ids in order, skipping duplicates and missing ids", () => {
    expect(
      resolvePromptEntries([tests.id, "missing", security.id, tests.id], [security, tests]),
    ).toEqual([tests, security]);
    expect(resolvePromptEntries(undefined, [security])).toEqual([]);
  });

  it("composes the responsibility and prompts into markdown instructions", () => {
    expect(composeRoleInstructions("  Review the diff.  ", [security, tests])).toBe(
      "Review the diff.\n\n## Security\n\nCheck authentication and input validation.\n\n## Tests\n\nRun the test suite.",
    );
    expect(composeRoleInstructions("  ", [security])).toBe(
      "## Security\n\nCheck authentication and input validation.",
    );
  });

  it("builds a role from inline text plus selected prompts", () => {
    expect(
      roleFromData(
        { roleName: "Reviewer", roleText: "Review the diff.", promptIds: [security.id] },
        [security],
      ),
    ).toEqual({
      name: "Reviewer",
      instructions: "Review the diff.\n\n## Security\n\nCheck authentication and input validation.",
    });
  });

  it("falls back to the first selected prompt name when the role has no name", () => {
    expect(roleFromData({ promptIds: [security.id] }, [security])).toEqual({
      name: "Security",
      instructions: "## Security\n\nCheck authentication and input validation.",
    });
  });

  it("truncates the fallback role name to the backend limit", () => {
    const longName = "n".repeat(80);
    const longPrompt = { ...security, name: longName };
    expect(roleFromData({ promptIds: [longPrompt.id] }, [longPrompt])?.name).toHaveLength(60);
  });

  it("ignores unknown prompt ids and returns undefined without instructions", () => {
    expect(
      roleFromData({ roleName: "Reviewer", promptIds: ["missing"] }, [security]),
    ).toBeUndefined();
  });
});

describe("prompt schema", () => {
  it("requires a name and content and trims values", () => {
    expect(promptSchema.safeParse({ name: "   ", content: "ok" }).success).toBe(false);
    expect(promptSchema.safeParse({ name: "Name", content: "   " }).success).toBe(false);
    expect(promptSchema.parse({ name: "  Name  ", content: "  Content  " })).toEqual({
      name: "Name",
      content: "Content",
    });
    expect(promptInput({ name: " Name ", content: " Content " })).toEqual({
      name: "Name",
      content: "Content",
    });
  });

  it("enforces the instruction byte budget", () => {
    const atLimit = "a".repeat(MAX_INSTRUCTION_BYTES);
    expect(promptSchema.safeParse({ name: "Name", content: atLimit }).success).toBe(true);
    expect(promptSchema.safeParse({ name: "Name", content: `${atLimit}a` }).success).toBe(false);
    expect(
      promptSchema.safeParse({ name: "Name", content: "é".repeat(MAX_INSTRUCTION_BYTES / 2 + 1) })
        .success,
    ).toBe(false);
  });
});
