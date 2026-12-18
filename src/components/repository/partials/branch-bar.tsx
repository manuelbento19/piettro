import { useRef, useState, type FormEvent } from "react";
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
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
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
  const keepCreateFocusRef = useRef(false);
  const restoreBranchFocusRef = useRef(true);
  const branchTriggerRef = useRef<HTMLButtonElement>(null);
  const busy = pending !== null;
  const currentLabel = status.detached ? "Detached HEAD" : status.branch || "No branch";

  const handleCreateOpenChange = (open: boolean) => {
    setCreating(open);
    if (open) {
      restoreBranchFocusRef.current = true;
    } else {
      setName("");
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    const ok = await onCreateBranch(trimmed);
    if (ok) handleCreateOpenChange(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2">
      <Popover open={creating} onOpenChange={handleCreateOpenChange}>
        <PopoverAnchor asChild>
          <span className="inline-flex min-w-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={branchTriggerRef}
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="max-w-64"
                >
                  <GitBranch />
                  <span className="truncate font-mono text-xs">{currentLabel}</span>
                  <ChevronDown className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-64"
                onCloseAutoFocus={(event) => {
                  if (!keepCreateFocusRef.current) return;
                  keepCreateFocusRef.current = false;
                  event.preventDefault();
                }}
              >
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
                    {branch.current ? (
                      <Check className="text-emerald-600 dark:text-emerald-400" />
                    ) : null}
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
                  onSelect={() => {
                    keepCreateFocusRef.current = true;
                    setCreating(true);
                  }}
                >
                  <Plus />
                  New branch…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-72 p-3"
          aria-label="Create branch"
          onCloseAutoFocus={() => {
            if (restoreBranchFocusRef.current) branchTriggerRef.current?.focus();
          }}
          onPointerDownOutside={() => {
            restoreBranchFocusRef.current = false;
          }}
          onFocusOutside={() => {
            restoreBranchFocusRef.current = false;
          }}
        >
          <form onSubmit={(event) => void handleCreate(event)} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <p className="text-[12px] font-medium">New branch</p>
              <p className="text-[11px] text-muted-foreground">
                Create from the current HEAD and switch to it.
              </p>
            </div>
            <Input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="feature/my-branch"
              aria-label="New branch name"
              disabled={busy}
              className="font-mono text-xs"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => handleCreateOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy || !name.trim()}>
                {busy ? <LoaderCircle className="animate-spin" /> : <Plus />}
                Create
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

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
