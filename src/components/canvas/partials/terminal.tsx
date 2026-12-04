import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeProps, NodeResizer, useReactFlow } from "@xyflow/react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { CircleStop, Settings2, X } from "lucide-react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { useWorkspacePath } from "@/components/canvas/workspace-path";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { Button } from "@/components/ui/button";
import { WORKSPACE_COLOR_HEX } from "@/constants/workspace";
import { DEFAULT_WORKSPACE_COLOR, DEFAULT_WORKSPACE_ICON } from "@/constants/workspace";
import { presetAppliesTo, roleFromData, sessionSummary } from "@/lib/agents";
import { errorCode, errorMessage, IPC_ERROR_CODES } from "@/lib/ipc";
import { resolveTerminalTheme } from "@/lib/terminal-theme";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";
import { useThemeStore } from "@/stores/theme";
import { FlowNode } from "@/types/canvas";
import type { ResolvedTheme } from "@/lib/terminal-theme";
import type { RoleSpec } from "@/types/agent";
import type { SessionKind, TerminalEvent } from "@/types/terminal";

import { NodeTitle } from "./node-title";
import { WorkspaceGlyph } from "./workspace-glyph";

type Props = NodeProps<FlowNode> & { kind: "terminal" | "agent" };

type Status = "idle" | "starting" | "running" | "stopped" | "exited" | "failed";

const STATUS_META: Record<Status, { label: string; dot: string; text: string }> = {
  idle: { label: "Idle", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  starting: {
    label: "Starting",
    dot: "animate-pulse bg-amber-400",
    text: "text-amber-600 dark:text-amber-400",
  },
  running: {
    label: "Running",
    dot: "bg-emerald-400",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  stopped: { label: "Stopped", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  exited: { label: "Exited", dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  failed: { label: "Failed", dot: "bg-destructive", text: "text-destructive" },
};

export function TerminalNode({ id, data, selected, kind }: Props) {
  const { updateNodeData, deleteElements } = useReactFlow();
  const { state } = useAgentsStore();
  const workspacePath = useWorkspacePath();
  const { workspace } = useWorkspaceOutlet();
  const [configOpen, setConfigOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);

  const isAgent = kind === "agent" || Boolean(data.provider);
  const sessionKind: SessionKind = isAgent ? "agent" : "shell";
  const provider = data.provider ?? undefined;
  const preset = state.presets.find((candidate) => candidate.id === data.presetId);
  const inlineConfig = useMemo(
    () =>
      provider && (data.model || data.agent) ? { model: data.model, agent: data.agent } : undefined,
    [data.agent, data.model, provider],
  );
  const config =
    preset && provider && presetAppliesTo(preset, provider) ? preset.config : inlineConfig;
  const [active, setActive] = useState(!isAgent || data.autoStart === true);
  const [status, setStatus] = useState<Status>(isAgent ? "idle" : "starting");
  const [failure, setFailure] = useState<string | null>(null);
  const [launchRole, setLaunchRole] = useState<RoleSpec | undefined>(() =>
    isAgent ? roleFromData(data) : undefined,
  );
  const appTheme = useThemeStore((state) => state.theme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const appResolvedTheme = appTheme === "system" ? systemTheme : appTheme;
  const palette = useMemo(
    () => resolveTerminalTheme(data.theme, appResolvedTheme),
    [data.theme, appResolvedTheme],
  );
  const paletteRef = useRef(palette);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const frameRef = useRef<number | null>(null);

  const scheduleFit = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const fitAddon = fitRef.current;
      const term = terminalRef.current;
      if (!fitAddon || !term) return;
      try {
        fitAddon.fit();
      } catch {
        return;
      }
      const sessionId = sessionIdRef.current;
      if (sessionId) {
        void terminalService.resize(sessionId, term.cols, term.rows).catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    if (!data.autoStart) return;
    updateNodeData(
      id,
      (node) => {
        const next = { ...node.data };
        delete next.autoStart;
        return next;
      },
      { replace: true },
    );
  }, [data.autoStart, id, updateNodeData]);

  useEffect(() => {
    if (appTheme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTheme(query.matches ? "dark" : "light");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [appTheme]);

  const launch = () => {
    setLaunchRole(isAgent ? roleFromData(data) : undefined);
    setFailure(null);
    setStatus("starting");
    setActive(true);
  };

  const stop = () => {
    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    if (sessionId) void terminalService.kill(sessionId).catch(() => {});
    setStatus("stopped");
    setActive(false);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      convertEol: true,
      fontFamily:
        data.font && data.font !== "System default mono"
          ? data.font
          : "Geist Mono, Menlo, monospace",
      fontSize: 12,
      theme: paletteRef.current.theme,
      cursorBlink: true,
      allowProposedApi: true,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);

    fitRef.current = fitAddon;
    scheduleFit();

    const inputSubscription = term.onData((input) => {
      const sessionId = sessionIdRef.current;
      if (sessionId) void terminalService.write(sessionId, input).catch(() => {});
    });

    const onDocumentMouseDown = (event: MouseEvent) => {
      if (!container.contains(event.target as Node | null)) term.clearSelection();
    };
    document.addEventListener("mousedown", onDocumentMouseDown);

    const observer = new ResizeObserver(scheduleFit);
    observer.observe(container);

    terminalRef.current = term;
    setTerminal(term);

    return () => {
      observer.disconnect();
      inputSubscription.dispose();
      document.removeEventListener("mousedown", onDocumentMouseDown);
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      if (fitRef.current === fitAddon) fitRef.current = null;
      if (terminalRef.current === term) terminalRef.current = null;
      term.dispose();
    };
  }, [data.font, scheduleFit]);

  useEffect(() => {
    const term = terminalRef.current;
    if (term) term.options.theme = palette.theme;
  }, [terminal, palette]);

  useEffect(() => {
    if (!terminal || !active) return;

    let disposed = false;
    let sessionId: string | null = null;
    let owned = false;

    const onEvent = (event: TerminalEvent) => {
      if (disposed) return;
      switch (event.event) {
        case "output":
          terminal.write(new Uint8Array(event.data.bytes));
          break;
        case "exit": {
          const detail =
            event.data.code != null
              ? `code ${event.data.code}`
              : event.data.signal
                ? `signal ${event.data.signal}`
                : "unknown";
          terminal.write(`\r\n\x1b[2m[process exited: ${detail}]\x1b[0m\r\n`);
          sessionIdRef.current = null;
          setStatus("exited");
          setActive(false);
          break;
        }
        case "error":
          terminal.write(`\r\n\x1b[31m[error: ${event.data.message}]\x1b[0m\r\n`);
          break;
      }
    };

    const connect = () =>
      terminalService.attachByNode(id, onEvent).catch((error) => {
        if (errorCode(error) !== IPC_ERROR_CODES.sessionNotFound) throw error;
        owned = true;
        return terminalService.start(
          {
            kind: sessionKind,
            cols: terminal.cols,
            rows: terminal.rows,
            ...(provider ? { provider } : {}),
            ...(config ? { config } : {}),
            ...(launchRole ? { role: launchRole } : {}),
            ...(workspacePath ? { cwd: workspacePath } : {}),
            nodeId: id,
            workspaceId: workspace.id,
          },
          onEvent,
        );
      });

    void connect()
      .then((info) => {
        if (disposed) {
          if (owned) void terminalService.kill(info.id).catch(() => {});
          return;
        }
        sessionId = info.id;
        sessionIdRef.current = info.id;
        setStatus("running");
        scheduleFit();
      })
      .catch((error) => {
        if (disposed) return;
        const message = errorMessage(error);
        terminal.write(`\r\n\x1b[31m[failed to start: ${message}]\x1b[0m\r\n`);
        setFailure(message);
        setStatus("failed");
        setActive(false);
      });

    return () => {
      disposed = true;
      sessionIdRef.current = null;
      if (sessionId && owned) void terminalService.kill(sessionId).catch(() => {});
    };
  }, [
    terminal,
    active,
    sessionKind,
    provider,
    config,
    launchRole,
    workspacePath,
    workspace.id,
    id,
    scheduleFit,
  ]);

  const summary = sessionSummary(data, state.providers, state.presets);
  const accentHex = WORKSPACE_COLOR_HEX[data.accent ?? DEFAULT_WORKSPACE_COLOR];
  const iconColor = `color-mix(in oklab, ${accentHex} 75%, var(--foreground))`;
  const statusMeta = STATUS_META[status];
  const terminalForeground = palette.theme.foreground ?? "#ffffff";
  const terminalRed = palette.theme.red ?? "#f87171";

  const renderIcon = (className: string, style?: CSSProperties) => {
    if (data.provider) {
      return <AgentIcon provider={data.provider} className={className} style={style} />;
    }
    if (kind === "agent") {
      return <span className={cn(className, "rounded-sm bg-muted-foreground/40")} />;
    }
    return (
      <WorkspaceGlyph
        icon={data.icon ?? DEFAULT_WORKSPACE_ICON}
        className={className}
        style={style}
      />
    );
  };

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={320}
        minHeight={220}
        color="var(--primary)"
        handleClassName="nodrag nopan resize-handle"
        lineClassName="nodrag nopan resize-line"
        onResizeEnd={scheduleFit}
      />
      <div
        className={cn(
          "relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]",
          selected ? "border-primary/40 ring-2 ring-primary/60" : "border-border/80",
        )}
        style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 6%, var(--card))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: accentHex }} />
        <div
          className="node-drag-handle flex h-9 cursor-grab items-center gap-2 border-b border-border/70 px-2.5"
          style={{ backgroundColor: `color-mix(in oklab, ${accentHex} 18%, var(--card))` }}
        >
          {renderIcon("size-3.5 shrink-0", { color: iconColor })}
          <NodeTitle
            value={data.title}
            placeholder={kind === "agent" ? "Agent" : "Terminal"}
            onChange={(title) => updateNodeData(id, { title })}
          />
          <span
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-background/40 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]",
              statusMeta.text,
            )}
          >
            <span className={cn("size-1.5 rounded-full", statusMeta.dot)} />
            {statusMeta.label}
          </span>
          {(status === "running" || status === "starting") && (
            <Button
              size="icon-xs"
              variant="ghost"
              className="nodrag"
              title="Stop session"
              aria-label="Stop session"
              onClick={stop}
            >
              <CircleStop />
            </Button>
          )}
          <Button
            size="icon-xs"
            variant="ghost"
            className="nodrag"
            title={kind === "agent" ? "Configure agent" : "Configure terminal"}
            aria-label={kind === "agent" ? "Configure agent" : "Configure terminal"}
            onClick={() => setConfigOpen(true)}
          >
            <Settings2 />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            className="nodrag"
            title={kind === "agent" ? "Delete agent" : "Delete terminal"}
            aria-label={kind === "agent" ? "Delete agent" : "Delete terminal"}
            onClick={() => setDeleteOpen(true)}
          >
            <X />
          </Button>
        </div>
        <div className="relative flex-1" style={{ backgroundColor: palette.background }}>
          <div ref={containerRef} className="nodrag nowheel h-full w-full overflow-hidden p-1" />
          {!active && (
            <div
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-5 text-center"
              style={{
                backgroundColor: `color-mix(in srgb, ${palette.background} 88%, transparent)`,
              }}
            >
              <span
                className="flex size-10 items-center justify-center rounded-xl border"
                style={{
                  borderColor: `color-mix(in srgb, ${terminalForeground} 14%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${terminalForeground} 7%, transparent)`,
                }}
              >
                {renderIcon("size-4", {
                  color: `color-mix(in oklab, ${accentHex} 72%, ${terminalForeground})`,
                })}
              </span>
              <div className="flex max-w-full flex-col gap-1">
                <p
                  className="line-clamp-2 text-sm font-medium"
                  style={{ color: terminalForeground }}
                >
                  {summary}
                </p>
                {failure ? (
                  <p
                    className="line-clamp-2 max-w-full text-xs"
                    style={{ color: terminalRed }}
                    title={failure}
                  >
                    {failure}
                  </p>
                ) : status === "failed" ? (
                  <p className="text-xs" style={{ color: terminalRed }}>
                    Failed to start
                  </p>
                ) : (
                  <p
                    className="text-xs"
                    style={{
                      color: `color-mix(in srgb, ${terminalForeground} 60%, transparent)`,
                    }}
                  >
                    {status === "idle" ? "Not started yet" : "Session stopped"}
                  </p>
                )}
              </div>
              <Button size="sm" variant="secondary" className="nodrag" onClick={launch}>
                {isAgent
                  ? status === "exited" || status === "stopped" || status === "failed"
                    ? "Restart agent"
                    : "Start agent"
                  : "Restart terminal"}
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
        <DeleteNodeDialog
          node={{ type: kind, data }}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onConfirm={() => void deleteElements({ nodes: [{ id }] })}
        />
      </div>
    </>
  );
}
