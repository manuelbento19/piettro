import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeProps, useReactFlow } from "@xyflow/react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { CircleStop, Ellipsis, Eraser, Eye, Pencil, Play, RotateCw, Trash2 } from "lucide-react";
import { cn } from "cn";

import { useWorkspacePath } from "@/components/canvas/workspace-path";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import { EditTerminalDialog } from "@/components/drawers/canvas/edit";
import { TerminalDetailsDialog } from "@/components/drawers/canvas/terminal-details";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";
import { presetAppliesTo, roleFromData, sessionSummary } from "@/lib/agents";
import { nodeAccentHex, nodeIconColor } from "@/lib/canvas";
import { errorCode, errorMessage, IPC_ERROR_CODES } from "@/lib/ipc";
import { resolveTerminalTheme } from "@/lib/terminal-theme";
import * as terminalService from "@/services/terminal";
import { useAgentsStore } from "@/stores/agents";
import { useThemeStore } from "@/stores/theme";
import { FlowNode } from "@/types/canvas";
import type { ResolvedTheme } from "@/lib/terminal-theme";
import type { RoleSpec } from "@/types/agent";
import type { SessionKind, TerminalEvent } from "@/types/terminal";

import { NodeFrame } from "./node-frame";
import { NodeGlyph } from "./node-glyph";
import { NodeTitle } from "./node-title";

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

export function TerminalNode({ id, data, selected, kind, isConnectable }: Props) {
  const { updateNodeData, deleteElements } = useReactFlow();
  const { state } = useAgentsStore();
  const workspacePath = useWorkspacePath();
  const { workspace } = useWorkspaceOutlet();
  const [configOpen, setConfigOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);
  const disposeRef = useRef<(() => void) | null>(null);

  const isAgent = kind === "agent" || Boolean(data.provider);
  const desiredRef = useRef(!isAgent || data.autoStart === true);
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
  const startSpecRef = useRef({
    kind: sessionKind,
    provider,
    config,
    role: launchRole,
    cwd: workspacePath,
    workspaceId: workspace.id,
  });
  useEffect(() => {
    startSpecRef.current = {
      kind: sessionKind,
      provider,
      config,
      role: launchRole,
      cwd: workspacePath,
      workspaceId: workspace.id,
    };
  }, [sessionKind, provider, config, launchRole, workspacePath, workspace.id]);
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
    desiredRef.current = true;
    setLaunchRole(isAgent ? roleFromData(data) : undefined);
    setFailure(null);
    setStatus("starting");
    setActive(true);
    setSessionKey((key) => key + 1);
  };

  const stop = () => {
    desiredRef.current = false;
    disposeRef.current?.();
    disposeRef.current = null;
    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    if (sessionId) void terminalService.kill(sessionId).catch(() => {});
    setStatus("stopped");
    setActive(false);
  };

  const waitForSessionRelease = async () => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const sessions = await terminalService.list().catch(() => []);
      if (!sessions.some((session) => session.nodeId === id)) return;
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
  };

  const reset = () => {
    terminalRef.current?.reset();
  };

  const restart = () => {
    stop();
    void waitForSessionRelease().then(() => launch());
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
    if (!terminal) return;

    let disposed = false;
    const dispose = () => {
      disposed = true;
    };
    disposeRef.current = dispose;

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
          desiredRef.current = false;
          setStatus("exited");
          setActive(false);
          break;
        }
        case "error":
          terminal.write(`\r\n\x1b[31m[error: ${event.data.message}]\x1b[0m\r\n`);
          break;
      }
    };

    const fail = (error: unknown) => {
      const message = errorMessage(error);
      terminal.write(`\r\n\x1b[31m[failed to start: ${message}]\x1b[0m\r\n`);
      setFailure(message);
      setStatus("failed");
      setActive(false);
    };

    const connect = async () => {
      try {
        const info = await terminalService.attachByNode(id, onEvent);
        if (disposed) return;
        sessionIdRef.current = info.id;
        setStatus("running");
        setActive(true);
        scheduleFit();
      } catch (error) {
        if (disposed) return;
        if (errorCode(error) !== IPC_ERROR_CODES.sessionNotFound) {
          fail(error);
          return;
        }
        if (!desiredRef.current) {
          setStatus("idle");
          setActive(false);
          return;
        }
        try {
          const info = await terminalService.start(
            {
              ...startSpecRef.current,
              cols: terminal.cols,
              rows: terminal.rows,
              nodeId: id,
            },
            onEvent,
          );
          if (disposed) return;
          sessionIdRef.current = info.id;
          setStatus("running");
          setActive(true);
          scheduleFit();
        } catch (error) {
          if (disposed) return;
          fail(error);
        }
      }
    };

    void connect();

    return () => {
      disposed = true;
      if (disposeRef.current === dispose) disposeRef.current = null;
      sessionIdRef.current = null;
    };
  }, [terminal, id, sessionKey, scheduleFit]);

  const summary = sessionSummary(data, state.providers, state.presets);
  const accentHex = nodeAccentHex(data);
  const iconColor = nodeIconColor(accentHex);
  const statusMeta = STATUS_META[status];
  const terminalForeground = palette.theme.foreground ?? "#ffffff";
  const terminalRed = palette.theme.red ?? "#f87171";

  const renderIcon = (className: string, style?: CSSProperties) => (
    <NodeGlyph
      provider={data.provider}
      kind={kind}
      icon={data.icon}
      className={className}
      style={style}
      agentFallback="dot"
    />
  );

  return (
    <NodeFrame
      selected={selected}
      accentHex={accentHex}
      minWidth={320}
      minHeight={220}
      connectable
      isConnectable={isConnectable}
      onResizeEnd={scheduleFit}
      header={
        <>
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-xs"
                variant="ghost"
                className="nodrag"
                title={kind === "agent" ? "Agent actions" : "Terminal actions"}
                aria-label={kind === "agent" ? "Agent actions" : "Terminal actions"}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-48">
              <DropdownMenuItem onSelect={() => setDetailsOpen(true)}>
                <Eye />
                Details
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfigOpen(true)}>
                <Pencil />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={launch}
                disabled={status === "running" || status === "starting"}
              >
                <Play />
                Start
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={stop}
                disabled={status !== "running" && status !== "starting"}
              >
                <CircleStop />
                Stop
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={reset} disabled={!terminal}>
                <Eraser />
                Reset
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={restart}>
                <RotateCw />
                Restart
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2 />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    >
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
              <p className="line-clamp-2 text-sm font-medium" style={{ color: terminalForeground }}>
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
      <TerminalDetailsDialog
        terminal={{ type: kind, data }}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onDelete={() => {
          setDetailsOpen(false);
          setDeleteOpen(true);
        }}
      />
      <DeleteNodeDialog
        node={{ type: kind, data }}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={() => {
          void terminalService.killByNode(id).catch(() => {});
          void deleteElements({ nodes: [{ id }] });
        }}
      />
    </NodeFrame>
  );
}
