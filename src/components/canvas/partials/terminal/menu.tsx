import { CircleStop, Ellipsis, Eraser, Eye, Pencil, Play, RotateCw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { TerminalStatus } from "@/hooks/canvas/use-terminal-session";

type Props = {
  kind: "terminal" | "agent";
  status: TerminalStatus;
  hasTerminal: boolean;
  onDetails: () => void;
  onEdit: () => void;
  onLaunch: () => void;
  onStop: () => void;
  onReset: () => void;
  onRestart: () => void;
  onDelete: () => void;
};

export function TerminalMenu({
  kind,
  status,
  hasTerminal,
  onDetails,
  onEdit,
  onLaunch,
  onStop,
  onReset,
  onRestart,
  onDelete,
}: Props) {
  const label = kind === "agent" ? "Agent actions" : "Terminal actions";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-xs" variant="ghost" className="nodrag" title={label} aria-label={label}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-48">
        <DropdownMenuItem onSelect={onDetails}>
          <Eye />
          Details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={onLaunch}
          disabled={status === "running" || status === "starting"}
        >
          <Play />
          Start
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={onStop}
          disabled={status !== "running" && status !== "starting"}
        >
          <CircleStop />
          Stop
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onReset} disabled={!hasTerminal}>
          <Eraser />
          Reset
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onRestart}>
          <RotateCw />
          Restart
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
