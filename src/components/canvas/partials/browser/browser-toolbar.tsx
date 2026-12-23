import type { FormEvent } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";

type BrowserToolbarProps = {
  draft: string;
  error: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  currentUrl: string;
  onDraftChange: (value: string) => void;
  onClearError: () => void;
  onEscape: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onOpenExternal: () => void;
};

export function BrowserToolbar({
  draft,
  error,
  canGoBack,
  canGoForward,
  currentUrl,
  onDraftChange,
  onClearError,
  onEscape,
  onSubmit,
  onBack,
  onForward,
  onReload,
  onOpenExternal,
}: BrowserToolbarProps) {
  return (
    <>
      <form
        onSubmit={onSubmit}
        className="flex h-9 shrink-0 items-center gap-1 border-b border-border/70 px-2"
      >
        <NavButton icon={ArrowLeft} label="Back" disabled={!canGoBack} onClick={onBack} />
        <NavButton icon={ArrowRight} label="Forward" disabled={!canGoForward} onClick={onForward} />
        <NavButton icon={RotateCw} label="Reload" disabled={!currentUrl} onClick={onReload} />
        <input
          className={cn(
            "nodrag nowheel h-7 min-w-0 flex-1 rounded-md border bg-background/60 px-2 font-mono text-[11px] outline-none focus:border-primary/60",
            error ? "border-destructive/70" : "border-border/70",
          )}
          placeholder="http://localhost:3000"
          aria-label="Browser URL"
          aria-invalid={error ? true : undefined}
          title={error ?? "Enter a local or web URL"}
          spellCheck={false}
          autoComplete="off"
          value={draft}
          onChange={(event) => {
            onDraftChange(event.target.value);
            if (error) onClearError();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              onEscape();
              event.currentTarget.blur();
            }
          }}
        />
        <NavButton
          icon={ExternalLink}
          label="Open in browser"
          disabled={!currentUrl}
          onClick={onOpenExternal}
        />
      </form>
      {error ? (
        <p
          role="alert"
          className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-2.5 py-1 text-[10px] text-destructive"
        >
          {error}
        </p>
      ) : null}
    </>
  );
}

function NavButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="nodrag shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="size-3.5" />
    </Button>
  );
}
