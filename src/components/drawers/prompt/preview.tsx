import { ScrollText } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { utf8ByteLength } from "@/lib/text";
import type { PromptValues } from "@/schemas/prompt";

export function PromptPreview({ form }: { form: UseFormReturn<PromptValues> }) {
  const name = useWatch({ control: form.control, name: "name" });
  const content = useWatch({ control: form.control, name: "content" }) ?? "";
  const previewContent = content.trim();
  const bytes = utf8ByteLength(content);

  return (
    <aside className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Preview
        </span>
        <span className="rounded-full border border-border/70 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
          markdown
        </span>
      </div>

      <div className="rounded-lg border border-border/70 bg-card px-3 py-2.5 shadow-[0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-muted/50 text-muted-foreground">
            <ScrollText className="size-4" />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-[13px] font-medium",
                !name?.trim() && "text-muted-foreground",
              )}
            >
              {name?.trim() || "Untitled prompt"}
            </p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {bytes} {bytes === 1 ? "byte" : "bytes"}
            </p>
          </div>
        </div>
      </div>

      <div
        className={cn(
          "max-h-[152px] overflow-hidden rounded-lg border border-border/60 bg-card/40 px-3 py-2.5",
          "font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap",
          previewContent ? "text-foreground/80" : "text-muted-foreground",
        )}
      >
        {previewContent || "Your prompt preview will appear here."}
      </div>

      <p className="mt-auto text-[11px] leading-relaxed text-muted-foreground">
        Stored globally and available to select on any agent terminal.
      </p>
    </aside>
  );
}
