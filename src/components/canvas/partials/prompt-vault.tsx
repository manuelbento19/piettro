import { useMemo, useRef, useState } from "react";
import { Panel, useNodes, useReactFlow } from "@xyflow/react";
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  Eye,
  Pencil,
  Plus,
  ScrollText,
  Trash2,
  Unlink,
} from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";

import { CreatePromptDialog } from "@/components/drawers/prompt/create";
import { DeletePromptDialog } from "@/components/drawers/prompt/delete";
import { PromptDetailsDialog } from "@/components/drawers/prompt/details";
import { EditPromptDialog } from "@/components/drawers/prompt/edit";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  composeRoleInstructions,
  getProviderName,
  mergePromptIds,
  resolvePromptEntries,
  roleFromData,
} from "@/lib/agents";
import { reportError } from "@/lib/ipc";
import { MAX_INSTRUCTION_BYTES, utf8ByteLength } from "@/lib/text";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";
import type { PromptEntry } from "@/types/agent";
import type { FlowNode } from "@/types/canvas";

import { NodeGlyph } from "./node-glyph";

export function PromptVaultPopover() {
  const { updateNodeData } = useReactFlow();
  const nodes = useNodes<FlowNode>();
  const { state } = useAgentsStore();
  const { prompts, providers } = state;
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [targetMenuOpen, setTargetMenuOpen] = useState(false);
  const [selectedPromptIds, setSelectedPromptIds] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailsPrompt, setDetailsPrompt] = useState<PromptEntry | null>(null);
  const [editingPrompt, setEditingPrompt] = useState<PromptEntry | null>(null);
  const [deletingPrompt, setDeletingPrompt] = useState<PromptEntry | null>(null);

  const agents = useMemo(
    () =>
      nodes.filter(
        (node) =>
          node.type === "agent" || (node.type === "terminal" && Boolean(node.data.provider)),
      ),
    [nodes],
  );
  const target = agents.find((agent) => agent.id === targetId) ?? agents[0] ?? null;
  const targetLabel = target?.data.title?.trim() || "Agent";

  const selectedPrompts = resolvePromptEntries(selectedPromptIds, prompts);
  const selectedIds = selectedPrompts.map((prompt) => prompt.id);
  const existingIds = target && Array.isArray(target.data.promptIds) ? target.data.promptIds : [];
  const existingSet = new Set(existingIds);
  const additions = selectedIds.filter((promptId) => !existingSet.has(promptId));
  const projectedPrompts = resolvePromptEntries(
    target ? mergePromptIds(existingIds, selectedIds) : selectedIds,
    prompts,
  );
  const combined = composeRoleInstructions(target?.data.roleText, projectedPrompts);
  const bytes = utf8ByteLength(combined);
  const overBudget = bytes > MAX_INSTRUCTION_BYTES;
  const allAttached = Boolean(target) && selectedIds.length > 0 && additions.length === 0;
  const canInject = Boolean(target) && additions.length > 0 && !overBudget;
  const dialogOpenRef = useRef(false);

  const hint = !target
    ? "Add an agent to the canvas to inject prompts."
    : overBudget
      ? `Role and prompts exceed the ${MAX_INSTRUCTION_BYTES}-byte limit.`
      : selectedIds.length === 0
        ? existingIds.length > 0
          ? "Select prompts to inject, or use unlink to remove attached ones."
          : "Select prompts to inject into the target agent."
        : allAttached
          ? "Selected prompts are already attached. Use unlink to remove one."
          : `Applied to ${targetLabel} now if running, and on next start or restart.`;

  const toggle = (promptId: string) => {
    const isSelected = selectedIds.includes(promptId);
    setSelectedPromptIds(
      isSelected
        ? selectedIds.filter((candidate) => candidate !== promptId)
        : [...selectedIds, promptId],
    );
  };

  const inject = async () => {
    if (!target || !canInject || syncing) return;
    const nextIds = mergePromptIds(existingIds, selectedIds);
    const nextRole = roleFromData({ ...target.data, promptIds: nextIds }, prompts);
    updateNodeData(target.id, (node) => {
      const currentIds = Array.isArray(node.data.promptIds)
        ? (node.data.promptIds as string[])
        : [];
      return {
        ...node.data,
        promptIds: mergePromptIds(currentIds, selectedIds),
      };
    });
    setSyncing(true);
    try {
      const { live } = await terminalService.syncRole(target.id, nextRole);
      setSelectedPromptIds([]);
      toast.success(
        `Injected ${additions.length} ${additions.length === 1 ? "prompt" : "prompts"} into ${targetLabel}`,
        {
          description: live
            ? "The running agent was told to reload its instructions. Future restarts keep them."
            : "They will be applied when the agent next starts or restarts.",
        },
      );
    } catch (error) {
      setSelectedPromptIds([]);
      reportError(error, "prompt-inject");
    } finally {
      setSyncing(false);
    }
  };

  const detach = async (prompt: PromptEntry) => {
    if (!target || syncing) return;
    const nextIds = existingIds.filter((promptId) => promptId !== prompt.id);
    const nextRole = roleFromData({ ...target.data, promptIds: nextIds }, prompts);
    updateNodeData(target.id, (node) => {
      const currentIds = Array.isArray(node.data.promptIds)
        ? (node.data.promptIds as string[])
        : [];
      return {
        ...node.data,
        promptIds: currentIds.filter((promptId) => promptId !== prompt.id),
      };
    });
    setSelectedPromptIds((ids) => ids.filter((promptId) => promptId !== prompt.id));
    setSyncing(true);
    try {
      const { live } = await terminalService.syncRole(target.id, nextRole);
      toast.success(`Removed ${prompt.name} from ${targetLabel}`, {
        description: live
          ? "The running agent was told to reload its instructions."
          : "Future starts and restarts will not include this prompt.",
      });
    } catch (error) {
      reportError(error, "prompt-detach");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Panel position="top-right">
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && dialogOpenRef.current) return;
          if (!nextOpen) setTargetMenuOpen(false);
          setOpen(nextOpen);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-8 gap-1.5 rounded-xl border border-border/70 bg-popover/80 px-2.5 text-xs font-medium text-muted-foreground shadow-[0_24px_48px_-30px_rgba(0,0,0,0.85)] backdrop-blur-xl hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
            aria-label="Open prompt vault"
          >
            <ScrollText className="size-3.5" />
            <span className="hidden sm:inline">Prompts</span>
            <span className="rounded-full border border-border/70 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] tabular-nums">
              {prompts.length}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="w-[380px] max-w-[calc(100vw-2rem)] p-0"
          aria-label="Prompt vault"
        >
          <div className="flex flex-col">
            <div className="flex items-start gap-2.5 border-b border-border/70 px-4 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
                <ScrollText className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">Prompt vault</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Select prompts to inject, or manage the vault.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                onClick={() => {
                  dialogOpenRef.current = true;
                  setCreateOpen(true);
                }}
              >
                <Plus className="size-3.5" />
                New
              </Button>
            </div>

            <div className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto p-2">
              {prompts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-card/30 px-3 py-5 text-center">
                  <p className="text-[12px] font-medium">No prompts in the vault</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Create a reusable prompt to inject into agents.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 h-7 gap-1 px-2.5 text-[11px]"
                    onClick={() => {
                      dialogOpenRef.current = true;
                      setCreateOpen(true);
                    }}
                  >
                    <Plus className="size-3.5" />
                    Create prompt
                  </Button>
                </div>
              ) : (
                prompts.map((prompt) => {
                  const isSelected = selectedIds.includes(prompt.id);
                  const attached = existingSet.has(prompt.id);
                  return (
                    <div
                      key={prompt.id}
                      className={cn(
                        "relative flex min-w-0 rounded-lg border transition-colors",
                        isSelected
                          ? "border-primary/45 bg-primary/[0.07]"
                          : "border-border/70 bg-card/40 hover:border-border hover:bg-accent/50",
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggle(prompt.id)}
                        className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-2 py-1.5 pr-28 text-left outline-hidden focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <span
                          className={cn(
                            "mt-1 flex size-4 shrink-0 items-center justify-center rounded border",
                            isSelected
                              ? "border-primary/40 bg-primary text-primary-foreground"
                              : "border-border/80 bg-card text-transparent",
                          )}
                        >
                          <Check className="size-3" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex min-h-6 min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "truncate text-[12px] leading-tight",
                                isSelected ? "font-semibold text-primary" : "font-medium",
                              )}
                            >
                              {prompt.name}
                            </span>
                            {attached ? (
                              <span className="ml-auto shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[8px] tracking-[0.08em] text-emerald-700 uppercase dark:text-emerald-400">
                                Attached
                              </span>
                            ) : null}
                          </span>
                          <span
                            className="block truncate text-[10.5px] leading-snug text-muted-foreground"
                            title={prompt.content}
                          >
                            {prompt.content}
                          </span>
                        </span>
                      </button>
                      <div className="absolute top-1.5 right-1 flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`View ${prompt.name} details`}
                          title="View prompt details"
                          onClick={() => {
                            dialogOpenRef.current = true;
                            setDetailsPrompt(prompt);
                          }}
                        >
                          <Eye />
                        </Button>
                        {attached && target ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            disabled={syncing}
                            className="text-muted-foreground hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-400"
                            aria-label={`Remove ${prompt.name} from ${targetLabel}`}
                            title="Remove from agent"
                            onClick={() => void detach(prompt)}
                          >
                            <Unlink />
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`Edit ${prompt.name}`}
                          title="Edit prompt"
                          onClick={() => {
                            dialogOpenRef.current = true;
                            setEditingPrompt(prompt);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Delete ${prompt.name}`}
                          title="Delete prompt"
                          onClick={() => {
                            dialogOpenRef.current = true;
                            setDeletingPrompt(prompt);
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-border/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                  {selectedIds.length} selected
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[9px] tabular-nums",
                    overBudget
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-border/70 bg-card/60 text-muted-foreground",
                  )}
                >
                  {bytes} / {MAX_INSTRUCTION_BYTES} B
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={agents.length === 0}
                  onClick={() => setTargetMenuOpen((menuOpen) => !menuOpen)}
                  className="h-8 w-full justify-between gap-2 px-2 text-[11px]"
                  aria-label="Target agent"
                  aria-expanded={targetMenuOpen}
                  title="Target agent"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {target ? (
                      <NodeGlyph
                        provider={target.data.provider}
                        kind="agent"
                        className="size-3.5 shrink-0"
                      />
                    ) : (
                      <ScrollText className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="truncate">{target ? targetLabel : "No agents on canvas"}</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 text-muted-foreground transition-transform",
                      targetMenuOpen && "rotate-180",
                    )}
                  />
                </Button>
                {targetMenuOpen && agents.length > 0 ? (
                  <div
                    role="listbox"
                    aria-label="Agents on canvas"
                    className="flex max-h-40 flex-col gap-0.5 overflow-y-auto rounded-lg border border-border/70 bg-popover/95 p-1 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)]"
                  >
                    <span className="px-2 py-1 text-[9px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      Inject into
                    </span>
                    {agents.map((agent) => {
                      const label = agent.data.title?.trim() || "Agent";
                      const provider = agent.data.provider
                        ? getProviderName(providers, agent.data.provider)
                        : "Not configured";
                      const active = target?.id === agent.id;
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setTargetId(agent.id);
                            setTargetMenuOpen(false);
                          }}
                          className={cn(
                            "flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left outline-hidden transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50",
                            active && "bg-accent/70",
                          )}
                        >
                          <NodeGlyph
                            provider={agent.data.provider}
                            kind="agent"
                            className="size-3.5 shrink-0"
                          />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-[12px] font-medium">{label}</span>
                            <span className="truncate text-[10px] text-muted-foreground">
                              {provider}
                            </span>
                          </span>
                          {active ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-2">
                <p
                  className={cn(
                    "text-[11px] leading-snug",
                    overBudget ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {hint}
                </p>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canInject || syncing}
                  aria-busy={syncing}
                  onClick={() => void inject()}
                  className="h-8 w-full gap-1.5 text-[11px]"
                >
                  <ArrowDownToLine className="size-3.5" />
                  {syncing ? "Syncing..." : "Inject into agent"}
                </Button>
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <CreatePromptDialog
        open={createOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) dialogOpenRef.current = false;
          setCreateOpen(nextOpen);
        }}
      />
      {detailsPrompt ? (
        <PromptDetailsDialog
          prompt={detailsPrompt}
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              dialogOpenRef.current = false;
              setDetailsPrompt(null);
            }
          }}
          onEdit={() => {
            dialogOpenRef.current = true;
            setEditingPrompt(detailsPrompt);
            setDetailsPrompt(null);
          }}
          onDelete={() => {
            dialogOpenRef.current = true;
            setDeletingPrompt(detailsPrompt);
            setDetailsPrompt(null);
          }}
        />
      ) : null}
      {editingPrompt ? (
        <EditPromptDialog
          prompt={editingPrompt}
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              dialogOpenRef.current = false;
              setEditingPrompt(null);
            }
          }}
        />
      ) : null}
      {deletingPrompt ? (
        <DeletePromptDialog
          prompt={deletingPrompt}
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              dialogOpenRef.current = false;
              setDeletingPrompt(null);
            }
          }}
        />
      ) : null}
    </Panel>
  );
}
