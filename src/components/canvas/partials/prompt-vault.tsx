import { ArrowDownToLine, Plus, ScrollText } from "lucide-react";
import { cn } from "cn";

import { CreatePromptDialog } from "@/components/drawers/prompt/create";
import { DeletePromptDialog } from "@/components/drawers/prompt/delete";
import { PromptDetailsDialog } from "@/components/drawers/prompt/details";
import { EditPromptDialog } from "@/components/drawers/prompt/edit";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAX_INSTRUCTION_BYTES } from "@/lib/text";

import { AgentTargetPicker } from "./agent-target-picker";
import { PromptRow } from "./prompt-row";
import { usePromptVault } from "./use-prompt-vault";

export function PromptVaultPopover() {
  const {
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
    toggleTargetMenu,
    selectTarget,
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
  } = usePromptVault();

  return (
    <>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-8 gap-1.5 rounded-xl border border-border/70 bg-popover px-2.5 text-xs font-medium text-muted-foreground shadow-[0_24px_48px_-30px_rgba(0,0,0,0.85)] hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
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
                onClick={openCreate}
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
                    onClick={openCreate}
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
                    <PromptRow
                      key={prompt.id}
                      prompt={prompt}
                      selected={isSelected}
                      attached={attached}
                      removable={attached && target !== null}
                      syncing={syncing}
                      targetLabel={targetLabel}
                      onToggle={() => toggle(prompt.id)}
                      onDetails={() => showDetails(prompt)}
                      onDetach={() => void detach(prompt)}
                      onEdit={() => showEdit(prompt)}
                      onDelete={() => showDelete(prompt)}
                    />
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

              <AgentTargetPicker
                agents={agents}
                providers={providers}
                target={target}
                targetLabel={targetLabel}
                open={targetMenuOpen}
                onToggle={toggleTargetMenu}
                onSelect={selectTarget}
              />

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
      <CreatePromptDialog open={createOpen} onOpenChange={closeCreate} />
      {detailsPrompt ? (
        <PromptDetailsDialog
          prompt={detailsPrompt}
          open
          onOpenChange={closeDetails}
          onEdit={editFromDetails}
          onDelete={deleteFromDetails}
        />
      ) : null}
      {editingPrompt ? (
        <EditPromptDialog prompt={editingPrompt} open onOpenChange={closeEdit} />
      ) : null}
      {deletingPrompt ? (
        <DeletePromptDialog prompt={deletingPrompt} open onOpenChange={closeDelete} />
      ) : null}
    </>
  );
}
