import { lazy, Suspense, type ComponentProps } from "react";
import { cn } from "cn";

import { Skeleton } from "@/components/ui/skeleton";

const MarkdownEditor = lazy(() =>
  import("@/components/markdown-editor").then((module) => ({ default: module.MarkdownEditor })),
);

type Props = ComponentProps<typeof MarkdownEditor>;

export function LazyMarkdownEditor(props: Props) {
  return (
    <Suspense fallback={<MarkdownEditorFallback className={props.className} />}>
      <MarkdownEditor {...props} />
    </Suspense>
  );
}

function MarkdownEditorFallback({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("flex min-h-0 w-full flex-1 flex-col gap-2.5 overflow-hidden p-3", className)}
    >
      <Skeleton className="h-3 w-2/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-5/6" />
    </div>
  );
}
