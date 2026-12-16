import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import { useResolvedTheme } from "@/hooks/ui/use-resolved-theme";
import { capture } from "@/lib/analytics";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import { roleFromData } from "@/lib/agents";
import { errorCode, errorMessage, IPC_ERROR_CODES } from "@/lib/ipc";
import { resolveTerminalTheme } from "@/lib/terminal-theme";
import * as terminalService from "@/services/terminal";
import type { AgentLaunchConfig, PromptEntry, RoleSpec } from "@/types/agent";
import type { CanvasNodeData } from "@/types/canvas";
import type { SessionKind, TerminalEvent } from "@/types/terminal";

export type TerminalStatus = "idle" | "starting" | "running" | "stopped" | "exited" | "failed";

type Options = {
  id: string;
  data: CanvasNodeData;
  isAgent: boolean;
  sessionKind: SessionKind;
  provider: string | undefined;
  config: AgentLaunchConfig | undefined;
  prompts: PromptEntry[];
  workspacePath: string | undefined;
  workspaceId: string;
};

export function useTerminalSession({
  id,
  data,
  isAgent,
  sessionKind,
  provider,
  config,
  prompts,
  workspacePath,
  workspaceId,
}: Options) {
  const [sessionKey, setSessionKey] = useState(0);
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);
  const disposeRef = useRef<(() => void) | null>(null);
  const desiredRef = useRef(!isAgent || data.autoStart === true);
  const [active, setActive] = useState(!isAgent || data.autoStart === true);
  const [status, setStatus] = useState<TerminalStatus>(isAgent ? "idle" : "starting");
  const [failure, setFailure] = useState<string | null>(null);
  const [launchRole, setLaunchRole] = useState<RoleSpec | undefined>(() =>
    isAgent ? roleFromData(data, prompts) : undefined,
  );
  const startSpecRef = useRef({
    kind: sessionKind,
    provider,
    config,
    role: launchRole,
    cwd: workspacePath,
    workspaceId,
  });

  useEffect(() => {
    startSpecRef.current = {
      kind: sessionKind,
      provider,
      config,
      role: launchRole,
      cwd: workspacePath,
      workspaceId,
    };
  }, [sessionKind, provider, config, launchRole, workspacePath, workspaceId]);

  const appResolvedTheme = useResolvedTheme();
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

  const launch = () => {
    desiredRef.current = true;
    setLaunchRole(isAgent ? roleFromData(data, prompts) : undefined);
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
          if (startSpecRef.current.kind === "agent") {
            capture(ANALYTICS_EVENTS.agentSessionCreated, {
              provider: startSpecRef.current.provider ?? "unknown",
              has_role: Boolean(startSpecRef.current.role),
            });
          }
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

  return {
    containerRef,
    terminal,
    status,
    active,
    failure,
    launch,
    stop,
    reset,
    restart,
    scheduleFit,
    palette,
  };
}
