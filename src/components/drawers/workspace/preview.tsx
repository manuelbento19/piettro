import { WorkspaceGlyph } from "@/components/canvas/partials/workspace-glyph";
import { WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import type { WorkspaceColor, WorkspaceIcon } from "@/types/workspace";

type Props = {
  icon: WorkspaceIcon;
  color: WorkspaceColor;
  name: string;
  projectPath: string;
};

export function WorkspacePreview({ icon, color, name, projectPath }: Props) {
  const hex = WORKSPACE_COLOR_HEX[color];

  return (
    <aside className="self-start rounded-2xl border border-border/70 bg-muted/20 p-4">
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        Preview
      </p>
      <div
        className="mt-3 rounded-xl border p-3.5"
        style={{
          borderColor: `${hex}40`,
          backgroundImage: `linear-gradient(135deg, ${hex}1f, transparent 72%)`,
        }}
      >
        <span
          className="flex size-10 items-center justify-center rounded-xl border"
          style={{ color: hex, backgroundColor: `${hex}1f`, borderColor: `${hex}4d` }}
        >
          <WorkspaceGlyph icon={icon} className="size-5" />
        </span>
        <p className="mt-3 truncate text-[13px] font-medium">{name.trim() || "Workspace name"}</p>
        <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
          {projectPath || "No folder selected"}
        </p>
        <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-2.5">
          <span className="size-1.5 rounded-full" style={{ backgroundColor: hex }} />
          <span className="text-[10px] text-muted-foreground">Sidebar appearance</span>
        </div>
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        Icon and color help you tell workspaces apart in the sidebar.
      </p>
    </aside>
  );
}
