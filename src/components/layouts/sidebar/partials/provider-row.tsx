import { useState } from "react";
import { cn } from "cn";

import { AgentIcon } from "@/components/agents/agent-icon";
import { ProviderDetailsDialog } from "@/components/drawers/provider/details";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { PROVIDER_ICON_COLORS } from "@/constants/agents";
import type { ProviderInfo } from "@/types/agent";

type Props = {
  provider: ProviderInfo;
};

export function ProviderRow({ provider }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={
            provider.installed
              ? `${provider.command}${provider.version ? ` · v${provider.version}` : ""}`
              : provider.installHint
          }
          className="text-sidebar-foreground/75 hover:text-sidebar-foreground"
          onClick={() => setOpen(true)}
        >
          <span className="relative flex size-4 shrink-0 items-center justify-center">
            <AgentIcon
              provider={provider.id}
              className="size-3.5"
              style={{ color: PROVIDER_ICON_COLORS[provider.id] }}
            />
            <span
              className={cn(
                "absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-2 ring-sidebar",
                provider.installed ? "bg-emerald-400" : "bg-muted-foreground/40",
              )}
            />
          </span>
          <span>{provider.displayName}</span>
          <span className="ml-auto font-mono text-[10px] text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">
            {provider.installed
              ? provider.version
                ? `v${provider.version}`
                : "installed"
              : "not found"}
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <ProviderDetailsDialog provider={provider} open={open} onOpenChange={setOpen} />
    </>
  );
}
