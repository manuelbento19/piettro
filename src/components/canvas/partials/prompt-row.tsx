import { Check, Eye, Pencil, Trash2, Unlink } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import type { PromptEntry } from "@/types/agent";

export function PromptRow({
  prompt,
  selected,
  attached,
  removable,
  syncing,
  targetLabel,
  onToggle,
  onDetails,
  onDetach,
  onEdit,
  onDelete,
}: {
  prompt: PromptEntry;
  selected: boolean;
  attached: boolean;
  removable: boolean;
  syncing: boolean;
  targetLabel: string;
  onToggle: () => void;
  onDetails: () => void;
  onDetach: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        "relative flex min-w-0 rounded-lg border transition-colors",
        selected
          ? "border-primary/45 bg-primary/[0.07]"
          : "border-border/70 bg-card/40 hover:border-border hover:bg-accent/50",
      )}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-2 py-1.5 pr-28 text-left outline-hidden focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span
          className={cn(
            "mt-1 flex size-4 shrink-0 items-center justify-center rounded border",
            selected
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
                selected ? "font-semibold text-primary" : "font-medium",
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
          onClick={onDetails}
        >
          <Eye />
        </Button>
        {removable ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={syncing}
            className="text-muted-foreground hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-400"
            aria-label={`Remove ${prompt.name} from ${targetLabel}`}
            title="Remove from agent"
            onClick={onDetach}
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
          onClick={onEdit}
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
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}
