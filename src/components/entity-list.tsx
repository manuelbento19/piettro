import type { ReactNode } from "react";
import { cn } from "cn";
import { ArrowUpRight, Ellipsis, LoaderCircle, Workflow, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type EntityListPageProps = {
  workspaceName: string;
  title: string;
  description: string;
  count: number;
  loading: boolean;
  children: ReactNode;
};

export function EntityListPage({
  workspaceName,
  title,
  description,
  count,
  loading,
  children,
}: EntityListPageProps) {
  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-8 md:px-10 md:py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="truncate text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {workspaceName}
            </span>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {count}
              </span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/canvas">
              <Workflow />
              Open canvas
            </Link>
          </Button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function EntityGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

export type EntityCardAction = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
};

type EntityCardProps = {
  to: string;
  hex: string;
  icon: ReactNode;
  title: string;
  headerRight?: ReactNode;
  actions?: EntityCardAction[];
  children: ReactNode;
  footerLeft: ReactNode;
};

export function EntityCard({
  to,
  hex,
  icon,
  title,
  headerRight,
  actions = [],
  children,
  footerLeft,
}: EntityCardProps) {
  const card = (
    <div className="group relative">
      <Link
        to={to}
        className="relative flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card transition-all outline-none hover:-translate-y-0.5 hover:border-border hover:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.65)] focus-visible:ring-2 focus-visible:ring-ring/50"
        style={{ backgroundColor: `color-mix(in oklab, ${hex} 6%, var(--card))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: hex }} />
        <div
          className={cn(
            "flex h-9 items-center gap-2 border-b border-border/70 px-4",
            actions.length > 0 && "pr-10",
          )}
          style={{ backgroundColor: `color-mix(in oklab, ${hex} 18%, var(--card))` }}
        >
          {icon}
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
          {headerRight}
        </div>
        {children}
        <div className="flex h-7 items-center justify-between gap-2 border-t border-border/70 px-4">
          {footerLeft}
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
            Open
            <ArrowUpRight className="size-3" />
          </span>
        </div>
      </Link>
      {actions.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="absolute top-1.5 right-1.5 z-20 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
              aria-label={`Actions for ${title}`}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-48">
            {actions.map(({ label, icon: Icon, onSelect, destructive }) => (
              <DropdownMenuItem
                key={label}
                variant={destructive ? "destructive" : "default"}
                onSelect={onSelect}
              >
                <Icon />
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );

  if (actions.length === 0) return card;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{card}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        {actions.map(({ label, icon: Icon, onSelect, destructive }) => (
          <ContextMenuItem
            key={label}
            variant={destructive ? "destructive" : "default"}
            onSelect={onSelect}
          >
            <Icon />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function EmptyEntityState({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border bg-muted/60">
        {icon}
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link to="/canvas">
          <Workflow />
          Open canvas
        </Link>
      </Button>
    </div>
  );
}
