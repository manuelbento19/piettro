export type Variant = "page" | "widget";

export const STYLES = {
  page: {
    root: "flex min-h-0 flex-1 flex-col gap-3",
    loading:
      "flex flex-1 items-center justify-center [&_svg]:size-5 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    notice: "flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center",
    noticeIcon: "flex size-12 items-center justify-center rounded-xl border [&_svg]:size-6",
    noticeWidth: "max-w-md",
    title: "text-sm font-medium",
    description: "text-xs text-muted-foreground",
    alert:
      "flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive",
    branch: "",
    clean:
      "flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/80 bg-card/40 px-6 text-center",
    cleanIcon:
      "flex size-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 [&_svg]:size-6",
    files:
      "grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:grid-rows-1",
    list: "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card",
    listScroll: "min-h-0 flex-1 max-h-[50vh] overflow-y-auto",
    diffPlaceholder:
      "flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground",
    diffPlaceholderTitle: "text-sm text-foreground",
    diffPlaceholderText: "text-xs",
    diffCard: "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card",
    diffHeader: "flex items-center gap-2 border-b border-border/70 px-3 py-2",
    diffLoading:
      "flex flex-1 items-center justify-center [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    diffError: "flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center",
    diffBody: "min-h-0 flex-1",
    diffBodyContent: "max-h-[65vh]",
    diffEmpty: "flex flex-1 items-center justify-center px-6 text-center",
  },
  widget: {
    root: "flex min-h-0 flex-col",
    loading:
      "flex items-center justify-center px-6 py-10 [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    notice: "flex flex-col items-center justify-center gap-3 px-5 py-7 text-center",
    noticeIcon: "flex size-10 items-center justify-center rounded-xl border [&_svg]:size-5",
    noticeWidth: "max-w-xs",
    title: "text-[12px] font-medium",
    description: "text-[11px] text-muted-foreground",
    alert:
      "mx-2 mt-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive",
    branch: "p-2",
    clean:
      "flex flex-col items-center justify-center gap-2 border-t border-border/60 px-5 py-7 text-center",
    cleanIcon:
      "flex size-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 [&_svg]:size-4",
    files: "flex max-h-[260px] flex-col overflow-y-auto border-y border-border/60",
    list: "",
    listScroll: "",
    diffPlaceholder: "",
    diffPlaceholderTitle: "",
    diffPlaceholderText: "",
    diffCard: "flex flex-col border-t border-border/60",
    diffHeader: "flex items-center gap-1.5 border-t border-border/60 px-2 py-1.5",
    diffLoading:
      "flex max-h-[260px] min-h-32 items-center justify-center border-t border-border/60 [&_svg]:size-4 [&_svg]:animate-spin [&_svg]:text-muted-foreground",
    diffError:
      "flex max-h-[260px] min-h-32 flex-col items-center justify-center gap-2 border-t border-border/60 px-4 text-center",
    diffBody: "border-t border-border/60",
    diffBodyContent: "max-h-[260px]",
    diffEmpty:
      "flex max-h-[260px] min-h-32 items-center justify-center border-t border-border/60 px-4 text-center",
  },
} as const;
