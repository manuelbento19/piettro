import { Check, ChevronDown, ScrollText } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { getProviderName } from "@/lib/agents";
import type { ProviderInfo } from "@/types/agent";
import type { FlowNode } from "@/types/canvas";

import { NodeGlyph } from "./node-glyph";

export function AgentTargetPicker({
  agents,
  providers,
  target,
  targetLabel,
  open,
  onToggle,
  onSelect,
}: {
  agents: FlowNode[];
  providers: ProviderInfo[];
  target: FlowNode | null;
  targetLabel: string;
  open: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={agents.length === 0}
        onClick={onToggle}
        className="h-8 w-full justify-between gap-2 px-2 text-[11px]"
        aria-label="Target agent"
        aria-expanded={open}
        title="Target agent"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {target ? (
            <NodeGlyph provider={target.data.provider} kind="agent" className="size-3.5 shrink-0" />
          ) : (
            <ScrollText className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{target ? targetLabel : "No agents on canvas"}</span>
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </Button>
      {open && agents.length > 0 ? (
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
                onClick={() => onSelect(agent.id)}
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
                  <span className="truncate text-[10px] text-muted-foreground">{provider}</span>
                </span>
                {active ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
