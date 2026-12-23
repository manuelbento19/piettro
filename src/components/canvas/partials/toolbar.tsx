import { Panel } from "@xyflow/react";
import { Globe, MousePointer2, SquareTerminal, StickyNote, type LucideIcon } from "lucide-react";
import { cn } from "cn";

import type { CanvasArmKind } from "@/types/canvas";

type Props = {
  armedKind: CanvasArmKind | null;
  onSelect: () => void;
  onArm: (kind: CanvasArmKind) => void;
};

export function CanvasToolbar({ armedKind, onSelect, onArm }: Props) {
  return (
    <Panel position="top-center">
      <div className="flex items-center gap-0.5 rounded-xl border border-border/70 bg-popover/80 p-1 shadow-[0_24px_48px_-30px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <ToolButton icon={MousePointer2} label="Select" active={!armedKind} onClick={onSelect} />
        <ToolButton
          icon={StickyNote}
          label="Note"
          active={armedKind === "note"}
          onClick={() => onArm("note")}
        />
        <ToolButton
          icon={SquareTerminal}
          label="Terminal"
          active={armedKind === "terminal"}
          onClick={() => onArm("terminal")}
        />
        <ToolButton
          icon={Globe}
          label="Browser"
          active={armedKind === "browser"}
          onClick={() => onArm("browser")}
        />
      </div>
    </Panel>
  );
}

function ToolButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-[0_0_22px_-6px_var(--primary)]"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      <Icon className="size-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
