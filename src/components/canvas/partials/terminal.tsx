import { useEffect, useRef, useState } from "react";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { Settings2, X } from "lucide-react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { WORKSPACE_ICON_COMPONENTS, WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { DEFAULT_WORKSPACE_COLOR, DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { sessionSummary } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import { FlowNode } from "@/types/canvas";
import type { WorkspaceIcon } from "@/types/workspace";

type Props = NodeProps<FlowNode> & { kind: "terminal" | "agent" };

export function TerminalNode({ id, data, selected, kind }: Props) {
  const { updateNodeData } = useReactFlow();
  const { state } = useAgentsStore();
  const [configOpen, setConfigOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const [status, setStatus] = useState<"idle" | "connecting" | "running" | "exited">(
    data.provider || kind === "terminal" ? "idle" : "idle",
  );

  useEffect(() => {
    if (!containerRef.current || terminalRef.current) return;

    const term = new Terminal({
      fontFamily:
        data.font && data.font !== "System default mono"
          ? data.font
          : "Geist Mono, Menlo, monospace",
      fontSize: 12,
      theme: {
        background: "transparent",
        foreground: "#e5e5e5",
        cursor: "#e5e5e5",
      },
      cursorBlink: true,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);

    requestAnimationFrame(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    });

    terminalRef.current = term;
    fitRef.current = fitAddon;

    term.writeln("Piettro terminal");
    term.writeln("PTY integration pending...");
    setStatus("idle");

    const observer = new ResizeObserver(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      term.dispose();
      terminalRef.current = null;
      fitRef.current = null;
    };
  }, [data.font]);

  const summary = sessionSummary(data, state.providers, state.presets);
  const iconColor = WORKSPACE_COLOR_HEX[data.accent ?? DEFAULT_WORKSPACE_COLOR];

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-lg",
        selected ? "ring-2 ring-primary" : "border-border",
      )}
    >
      <div className="flex h-9 items-center gap-2 border-b border-border px-2.5">
        {data.provider ? (
          <AgentIcon provider={data.provider} className="size-3.5" style={{ color: iconColor }} />
        ) : kind === "agent" ? (
          <span className="size-3.5 rounded-sm bg-muted-foreground/40" />
        ) : (
          <WorkspaceGlyph
            icon={data.icon ?? DEFAULT_WORKSPACE_ICON}
            className="size-3.5"
            style={{ color: iconColor }}
          />
        )}
        <input
          className="nodrag min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
          placeholder={kind === "agent" ? "Agent" : "Terminal"}
          value={data.title ?? ""}
          onChange={(event) => updateNodeData(id, { title: event.target.value })}
        />
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{status}</span>
        <Button
          size="icon-xs"
          variant="ghost"
          className="nodrag"
          onClick={() => setConfigOpen(true)}
        >
          <Settings2 />
        </Button>
        <Button size="icon-xs" variant="ghost" className="nodrag">
          <X />
        </Button>
      </div>
      <div className="relative flex-1 bg-[#0a0a0a]">
        <div ref={containerRef} className="h-full w-full p-1" />
        {!data.provider && kind === "terminal" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0a0a0a]/80">
            <p className="text-xs text-muted-foreground">{summary}</p>
            <Button
              size="sm"
              variant="secondary"
              className="nodrag"
              onClick={() => setConfigOpen(true)}
            >
              <Settings2 />
              Configure
            </Button>
          </div>
        )}
      </div>
      {configOpen && (
        <EditTerminalDialog
          nodeId={id}
          kind={kind}
          data={data}
          onClose={() => setConfigOpen(false)}
        />
      )}
    </div>
  );
}

function WorkspaceGlyph({
  icon,
  className,
  style,
}: {
  icon: WorkspaceIcon;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = WORKSPACE_ICON_COMPONENTS[icon];
  return <Icon className={className} style={style} />;
}
