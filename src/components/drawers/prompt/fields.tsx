import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "cn";

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MAX_INSTRUCTION_BYTES, utf8ByteLength } from "@/lib/text";
import type { PromptValues } from "@/schemas/prompt";

type Props = {
  form: UseFormReturn<PromptValues>;
  autoFocus?: boolean;
};

export function PromptFields({ form, autoFocus = false }: Props) {
  const content = useWatch({ control: form.control, name: "content" }) ?? "";
  const bytes = utf8ByteLength(content);
  const overBudget = bytes > MAX_INSTRUCTION_BYTES;

  return (
    <div className="flex flex-col gap-5">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem className="gap-1.5">
            <FormLabel className="text-[12px] font-medium">Prompt name</FormLabel>
            <FormControl>
              <Input
                placeholder="Code review checklist"
                className="h-10 rounded-lg bg-card/40 px-3 text-sm"
                autoFocus={autoFocus}
                {...field}
              />
            </FormControl>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="content"
        render={({ field }) => (
          <FormItem className="gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <FormLabel className="text-[12px] font-medium">Instructions</FormLabel>
              <span
                className={cn(
                  "font-mono text-[10px] tabular-nums",
                  overBudget ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {bytes} / {MAX_INSTRUCTION_BYTES} bytes
              </span>
            </div>
            <FormControl>
              <Textarea
                {...field}
                rows={12}
                placeholder="Review the current changes for correctness, security, and clarity. Cite file paths and line numbers."
                className="min-h-[240px] resize-y bg-card/40 font-mono text-[12px] leading-relaxed"
              />
            </FormControl>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Injected as Markdown under a heading with this prompt&apos;s name. Markdown is
              supported.
            </p>
            <FormMessage className="text-[11px]" />
          </FormItem>
        )}
      />
    </div>
  );
}
