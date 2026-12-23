import { CircleAlert, Globe, MousePointer2, RotateCw, type LucideIcon } from "lucide-react";

type BrowserViewportProps = {
  title: string;
  currentUrl: string;
  previewSrc: string | null;
  previewLoading: boolean;
  reloadKey: number;
  selected: boolean;
};

export function BrowserViewport({
  title,
  currentUrl,
  previewSrc,
  previewLoading,
  reloadKey,
  selected,
}: BrowserViewportProps) {
  return (
    <div className="relative nowheel min-h-0 flex-1 overflow-hidden bg-muted/20 dark:bg-background/45">
      {currentUrl ? (
        previewSrc ? (
          <>
            <iframe
              key={`${currentUrl}|${previewSrc}#${reloadKey}`}
              src={previewSrc}
              title={`${title} preview`}
              className="h-full w-full border-0 bg-background"
            />
            {!selected && (
              <div className="absolute inset-0 z-10 flex items-end justify-center pb-3">
                <span className="pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-popover/90 px-2.5 py-1 text-[10px] text-muted-foreground opacity-0 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.8)] backdrop-blur transition-opacity group-hover/browser:opacity-100">
                  <MousePointer2 className="size-3" />
                  Click to interact
                </span>
              </div>
            )}
          </>
        ) : previewLoading ? (
          <div className="relative flex h-full items-center justify-center overflow-hidden">
            <ViewportGlow />
            <div className="relative inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1.5 text-xs text-muted-foreground shadow-[0_12px_30px_-22px_rgba(0,0,0,0.75)] backdrop-blur">
              <RotateCw className="size-3.5 animate-spin text-primary" />
              Preparing preview…
            </div>
          </div>
        ) : (
          <BrowserPlaceholder
            icon={CircleAlert}
            tone="danger"
            title="Preview unavailable"
            description="Enter a URL above to try again."
          />
        )
      ) : (
        <BrowserPlaceholder
          title="Preview a local or web app"
          description="Enter a local or web URL above to load a preview."
          hints={["localhost:3000", "https://example.com"]}
        />
      )}
    </div>
  );
}

function ViewportGlow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage:
          "radial-gradient(110% 85% at 50% 0%, color-mix(in oklab, var(--primary) 11%, transparent), transparent 65%)",
      }}
    />
  );
}

function BrowserPlaceholder({
  icon: Icon = Globe,
  tone = "default",
  title,
  description,
  hints,
}: {
  icon?: LucideIcon;
  tone?: "default" | "danger";
  title: string;
  description: string;
  hints?: string[];
}) {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden p-4">
      <ViewportGlow />
      <div className="relative flex max-w-[280px] flex-col items-center gap-3 text-center">
        <div
          className={
            tone === "danger"
              ? "flex size-12 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive shadow-[0_12px_28px_-20px_rgba(0,0,0,0.65)]"
              : "flex size-12 items-center justify-center rounded-2xl border border-border/70 bg-background/85 text-primary shadow-[0_12px_28px_-20px_rgba(0,0,0,0.65)] backdrop-blur"
          }
        >
          <Icon className="size-5" />
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium tracking-tight text-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {hints?.length ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {hints.map((hint) => (
              <span
                key={hint}
                className="rounded-md border border-border/70 bg-background/80 px-2 py-0.5 font-mono text-[10px] text-muted-foreground shadow-sm"
              >
                {hint}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
