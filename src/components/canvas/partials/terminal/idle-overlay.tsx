import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

import type { TerminalStatus } from "@/hooks/canvas/use-terminal-session";

type Props = {
  background: string;
  foreground: string;
  red: string;
  icon: ReactNode;
  summary: string;
  failure: string | null;
  status: TerminalStatus;
  isAgent: boolean;
  onLaunch: () => void;
};

export function TerminalIdleOverlay({
  background,
  foreground,
  red,
  icon,
  summary,
  failure,
  status,
  isAgent,
  onLaunch,
}: Props) {
  return (
    <div
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-5 text-center"
      style={{
        backgroundColor: `color-mix(in srgb, ${background} 88%, transparent)`,
      }}
    >
      <span
        className="flex size-10 items-center justify-center rounded-xl border"
        style={{
          borderColor: `color-mix(in srgb, ${foreground} 14%, transparent)`,
          backgroundColor: `color-mix(in srgb, ${foreground} 7%, transparent)`,
        }}
      >
        {icon}
      </span>
      <div className="flex max-w-full flex-col gap-1">
        <p className="line-clamp-2 text-sm font-medium" style={{ color: foreground }}>
          {summary}
        </p>
        {failure ? (
          <p className="line-clamp-2 max-w-full text-xs" style={{ color: red }} title={failure}>
            {failure}
          </p>
        ) : status === "failed" ? (
          <p className="text-xs" style={{ color: red }}>
            Failed to start
          </p>
        ) : (
          <p
            className="text-xs"
            style={{
              color: `color-mix(in srgb, ${foreground} 60%, transparent)`,
            }}
          >
            {status === "idle" ? "Not started yet" : "Session stopped"}
          </p>
        )}
      </div>
      <Button size="sm" variant="secondary" className="nodrag" onClick={onLaunch}>
        {isAgent
          ? status === "exited" || status === "stopped" || status === "failed"
            ? "Restart agent"
            : "Start agent"
          : "Restart terminal"}
      </Button>
    </div>
  );
}
