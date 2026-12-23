import type { ReactNode } from "react";
import { Globe, RotateCw } from "lucide-react";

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
    <div className="relative nowheel min-h-0 flex-1 bg-white">
      {currentUrl ? (
        previewSrc ? (
          <>
            <iframe
              key={`${currentUrl}|${previewSrc}#${reloadKey}`}
              src={previewSrc}
              title={`${title} preview`}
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
          <BrowserPlaceholder title="Preview unavailable">
            Enter a URL to try again.
          </BrowserPlaceholder>
        )
      ) : (
        <BrowserPlaceholder title="Preview a local or web app">
          Enter a URL such as{" "}
          <span className="font-mono text-foreground/80">http://localhost:3000</span> or{" "}
          <span className="font-mono text-foreground/80">https://example.com</span> to load it here.
        </BrowserPlaceholder>
      )}
    </div>
  );
}

function BrowserPlaceholder({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/20 p-4 text-center">
      <Globe className="size-6 text-muted-foreground/70" />
      <p className="text-xs font-medium text-foreground">{title}</p>
      <p className="max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}
