import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { CreatePresetDialog } from "@/components/drawers/preset/create";
import { EditPresetDialog } from "@/components/drawers/preset/edit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { getProviderName } from "@/lib/agents";
import { useAgentsStore } from "@/stores/agents";
import { AgentIcon } from "@/components/agents/agent-icon";

type Props = {
  children: ReactNode;
};

export function PresetsManagerDialog({ children }: Props) {
  const { state } = useAgentsStore();
  const { presets, providers } = state;

  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-[420px] gap-0 overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Presets</p>
            <p className="text-xs text-muted-foreground">Manage agent launch presets</p>
          </div>
          <CreatePresetDialog>
            <Button size="sm">
              <Plus />
              New
            </Button>
          </CreatePresetDialog>
        </div>
        <div className="max-h-[420px] overflow-y-auto p-1">
          {presets.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
              <p className="text-sm font-medium">No presets yet</p>
              <p className="text-xs text-muted-foreground">
                Create a preset to reuse provider, model, and agent settings.
              </p>
              <CreatePresetDialog>
                <Button size="sm" className="mt-1">
                  <Plus />
                  New preset
                </Button>
              </CreatePresetDialog>
            </div>
          ) : (
            presets.map((preset) => (
              <EditPresetDialog key={preset.id} preset={preset}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent"
                >
                  <AgentIcon provider={preset.provider} className="size-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{preset.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {getProviderName(providers, preset.provider)}
                    </p>
                  </div>
                </button>
              </EditPresetDialog>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
