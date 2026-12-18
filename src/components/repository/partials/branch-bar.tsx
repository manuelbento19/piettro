import { useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CloudDownload,
  GitBranch,
  LoaderCircle,
  Plus,
} from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { GitBranch as GitBranchInfo, GitStatus } from "@/types/git";

type BranchBarProps = {
  status: GitStatus;
  branches: GitBranchInfo[];
  pending: string | null;
  onSwitchBranch: (name: string) => Promise<boolean>;
  onCreateBranch: (name: string) => Promise<boolean>;
  onFetch: () => void;
  onPull: () => void;
  onPush: () => void;
};

const PILL =
  "inline-flex items-center gap-1 rounded-full border border-border/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground";

export function BranchBar({
  status,
  branches,
  pending,
  onSwitchBranch,
  onCreateBranch,
  onFetch,
  onPull,
  onPush,
}: BranchBarProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const busy = pending !== null;
  const currentLabel = status.detached ? "Detached HEAD" : status.branch || "No branch";

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    const ok = await onCreateBranch(trimmed);
    if (ok) {
      setCreating(false);
      setName("");
    }
  };

  const cancelCreate = () => {
    setCreating(false);
    setName("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={busy} className="max-w-64">
            <GitBranch />
            <span className="truncate font-mono text-xs">{currentLabel}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Local branches</DropdownMenuLabel>
          {branches.map((branch) => (
            <DropdownMenuItem
              key={branch.name}
              disabled={busy || branch.current}
              onSelect={() => {
                if (!branch.current) void onSwitchBranch(branch.name);
              }}
            >
              <GitBranch />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{branch.name}</span>
              {branch.current ? <Check className="text-emerald-600 dark:text-emerald-400" /> : null}
            </DropdownMenuItem>
          ))}
          {branches.length === 0 ? (
            <div className="px-2.5 py-1.5 text-xs text-muted-foreground">
              No local branches yet.
            </div>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={busy}
            onSelect={(event) => {
              event.preventDefault();
              setCreating(true);
            }}
          >
            <Plus />
            New branch…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {creating ? (
        <form onSubmit={(event) => void handleCreate(event)} className="flex items-center gap-1.5">
          <Input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="branch name"
            aria-label="New branch name"
            disabled={busy}
            className="h-7 w-40 font-mono text-xs"
          />
          <Button type="submit" size="sm" disabled={busy || !name.trim()}>
            Create
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={cancelCreate}>
            Cancel
          </Button>
        </form>
      ) : null}

      <div className="flex items-center gap-1.5">
        <span className={PILL}>{status.upstream ? `→ ${status.upstream}` : "No upstream"}</span>
        {status.ahead > 0 ? (
          <span className={cn(PILL, "text-sky-600 dark:text-sky-400")}>
            <ArrowUp className="size-3" />
            {status.ahead}
          </span>
        ) : null}
        {status.behind > 0 ? (
          <span className={cn(PILL, "text-amber-600 dark:text-amber-400")}>
            <ArrowDown className="size-3" />
            {status.behind}
          </span>
        ) : null}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {[
          { kind: "fetch", label: "Fetch", icon: CloudDownload, onClick: onFetch },
          { kind: "pull", label: "Pull", icon: ArrowDown, onClick: onPull },
          { kind: "push", label: "Push", icon: ArrowUp, onClick: onPush },
        ].map(({ kind, label, icon: Icon, onClick }) => (
          <Button
            key={kind}
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onClick}
          >
            {pending === kind ? <LoaderCircle className="animate-spin" /> : <Icon />}
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
