import { useMemo, useRef, useState } from "react";
import { useNodes, useReactFlow } from "@xyflow/react";
import { toast } from "sonner";

import {
  composeRoleInstructions,
  mergePromptIds,
  resolvePromptEntries,
  roleFromData,
} from "@/lib/agents";
import { canvasNodeKind } from "@/lib/canvas";
import { reportError } from "@/lib/ipc";
import { MAX_INSTRUCTION_BYTES, utf8ByteLength } from "@/lib/text";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";
import type { PromptEntry } from "@/types/agent";
import type { FlowNode } from "@/types/canvas";

export function usePromptVault() {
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
  const dialogOpenRef = useRef(false);

  const agents = useMemo(() => nodes.filter((node) => canvasNodeKind(node) === "agent"), [nodes]);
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

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && dialogOpenRef.current) return;
    if (!nextOpen) setTargetMenuOpen(false);
    setOpen(nextOpen);
  };

  const openCreate = () => {
    dialogOpenRef.current = true;
    setCreateOpen(true);
  };

  const closeCreate = (nextOpen: boolean) => {
    if (!nextOpen) dialogOpenRef.current = false;
    setCreateOpen(nextOpen);
  };

  const showDetails = (prompt: PromptEntry) => {
    dialogOpenRef.current = true;
    setDetailsPrompt(prompt);
  };

  const closeDetails = (nextOpen: boolean) => {
    if (!nextOpen) {
      dialogOpenRef.current = false;
      setDetailsPrompt(null);
    }
  };

  const editFromDetails = () => {
    if (!detailsPrompt) return;
    dialogOpenRef.current = true;
    setEditingPrompt(detailsPrompt);
    setDetailsPrompt(null);
  };

  const deleteFromDetails = () => {
    if (!detailsPrompt) return;
    dialogOpenRef.current = true;
    setDeletingPrompt(detailsPrompt);
    setDetailsPrompt(null);
  };

  const showEdit = (prompt: PromptEntry) => {
    dialogOpenRef.current = true;
    setEditingPrompt(prompt);
  };

  const closeEdit = (nextOpen: boolean) => {
    if (!nextOpen) {
      dialogOpenRef.current = false;
      setEditingPrompt(null);
    }
  };

  const showDelete = (prompt: PromptEntry) => {
    dialogOpenRef.current = true;
    setDeletingPrompt(prompt);
  };

  const closeDelete = (nextOpen: boolean) => {
    if (!nextOpen) {
      dialogOpenRef.current = false;
      setDeletingPrompt(null);
    }
  };

  return {
    prompts,
    providers,
    agents,
    target,
    targetLabel,
    selectedIds,
    existingSet,
    bytes,
    overBudget,
    canInject,
    hint,
    syncing,
    open,
    handleOpenChange,
    targetMenuOpen,
    toggleTargetMenu: () => setTargetMenuOpen((menuOpen) => !menuOpen),
    selectTarget: (id: string) => {
      setTargetId(id);
      setTargetMenuOpen(false);
    },
    createOpen,
    openCreate,
    closeCreate,
    detailsPrompt,
    showDetails,
    closeDetails,
    editFromDetails,
    deleteFromDetails,
    editingPrompt,
    showEdit,
    closeEdit,
    deletingPrompt,
    showDelete,
    closeDelete,
    toggle,
    inject,
    detach,
  };
}
