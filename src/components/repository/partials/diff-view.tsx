import { cn } from "cn";

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockLine,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

function lineVariant(line: string): "default" | "added" | "removed" | "highlighted" {
  if (line.startsWith("@@")) return "highlighted";
  if (line.startsWith("+") && !line.startsWith("+++")) return "added";
  if (line.startsWith("-") && !line.startsWith("---")) return "removed";
  return "default";
}

const MAX_HIGHLIGHT_CHARS = 100_000;

type DiffViewProps = {
  diff: string;
  className?: string;
  contentClassName?: string;
};

export function DiffView({ diff, className, contentClassName }: DiffViewProps) {
  const language = diff.length <= MAX_HIGHLIGHT_CHARS ? "diff" : "text";
  const lines = useHighlightedCode(diff, language);
  const rawLines = diff.replace(/\n$/, "").split("\n");

  return (
    <CodeBlock size="sm" className={cn("min-w-0 rounded-none border-0 bg-transparent", className)}>
      <CodeBlockActions>
        <CodeBlockCopyButton value={diff} />
      </CodeBlockActions>
      <CodeBlockContent className={cn("min-w-max text-[11px] leading-5", contentClassName)}>
        {lines.map((line, index) => {
          const variant = lineVariant(rawLines[index] ?? "");
          return (
            <CodeBlockLine
              key={index}
              variant={variant}
              className={variant === "added" || variant === "removed" ? "after:hidden" : undefined}
              data-testid="diff-line"
            >
              {line}
            </CodeBlockLine>
          );
        })}
      </CodeBlockContent>
    </CodeBlock>
  );
}
