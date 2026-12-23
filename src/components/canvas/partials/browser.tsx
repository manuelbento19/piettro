import { NodeProps, useReactFlow } from "@xyflow/react";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  RotateCw,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

import { nodeAccentHex, nodeIconColor } from "@/lib/canvas";
import { openExternal } from "@/services/browser";
import type { FlowNode } from "@/types/canvas";

import { NodeFrame } from "./node-frame";
import { NodeTitle } from "./node-title";
import { useBrowserHistory } from "./use-browser-history";

export function BrowserNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const initialUrl = typeof data.url === "string" ? data.url : "";
  const {
    currentUrl,
    draft,
    setDraft,
    error,
    clearError,
    previewSrc,
    previewLoading,
    reloadKey,
    canGoBack,
    canGoForward,
    submit,
    back,
    forward,
    reload,
  } = useBrowserHistory(initialUrl, (url) => updateNodeData(id, { url }));
  const accentHex = nodeAccentHex(data);
  const iconColor = nodeIconColor(accentHex);

  const openExternally = () => {
    if (!currentUrl) return;
    void openExternal(currentUrl).catch(() => {
      toast.error("Could not open in your browser");
    });
  };

  return (
    <NodeFrame
      selected={selected}
      accentHex={accentHex}
      minWidth={360}
      minHeight={260}
      className="group/browser"
      header={
        <>
          <Globe className="size-3.5 shrink-0" style={{ color: iconColor }} />
          <NodeTitle
            value={data.title}
            placeholder="Browser"
            onChange={(title) => updateNodeData(id, { title })}
          />
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <form
          onSubmit={submit}
          className="flex h-9 shrink-0 items-center gap-1 border-b border-border/70 px-2"
        >
          <NavButton icon={ArrowLeft} label="Back" disabled={!canGoBack} onClick={back} />
          <NavButton icon={ArrowRight} label="Forward" disabled={!canGoForward} onClick={forward} />
          <NavButton icon={RotateCw} label="Reload" disabled={!currentUrl} onClick={reload} />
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
              setDraft(event.target.value);
              if (error) clearError();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setDraft(currentUrl);
                clearError();
                event.currentTarget.blur();
              }
            }}
          />
          <NavButton
            icon={ExternalLink}
            label="Open in browser"
            disabled={!currentUrl}
            onClick={openExternally}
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
        <div className="relative nowheel min-h-0 flex-1 bg-white">
          {currentUrl ? (
            previewSrc ? (
              <>
                <iframe
                  key={`${currentUrl}|${previewSrc}#${reloadKey}`}
                  src={previewSrc}
                  title={`${data.title?.trim() || "Browser"} preview`}
                  className="h-full w-full border-0 bg-white"
                />
                {!selected && (
                  <div className="absolute inset-0 z-10 flex items-end justify-center pb-3">
                    <span className="pointer-events-none rounded-full border border-border/60 bg-popover/90 px-2.5 py-1 text-[10px] text-muted-foreground opacity-0 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.8)] backdrop-blur transition-opacity group-hover/browser:opacity-100">
                      Click to interact
                    </span>
                  </div>
                )}
              </>
            ) : previewLoading ? (
              <div className="flex h-full items-center justify-center gap-2 bg-muted/20 text-xs text-muted-foreground">
                <RotateCw className="size-3.5 animate-spin" />
                Preparing preview…
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/20 p-4 text-center">
                <Globe className="size-6 text-muted-foreground/70" />
                <p className="text-xs font-medium text-foreground">Preview unavailable</p>
                <p className="max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
                  Enter a URL to try again.
                </p>
              </div>
            )
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/20 p-4 text-center">
              <Globe className="size-6 text-muted-foreground/70" />
              <p className="text-xs font-medium text-foreground">Preview a local or web app</p>
              <p className="max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
                Enter a URL such as{" "}
                <span className="font-mono text-foreground/80">http://localhost:3000</span> or{" "}
                <span className="font-mono text-foreground/80">https://example.com</span> to load it
                here.
              </p>
            </div>
          )}
        </div>
      </div>
    </NodeFrame>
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
    <button
      type="button"
      className="nodrag inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="size-3.5" />
    </button>
  );
}
