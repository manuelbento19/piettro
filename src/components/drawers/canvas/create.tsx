import { Plus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfigDialog } from "@/components/drawers/canvas/partials/config-dialog";
import { configureNodeDefaults, configureNodeSchema } from "@/schemas/canvas";
import { useAgentsStore } from "@/stores/agents";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { CanvasNodeData } from "@/types/canvas";

type Props = {
  kind?: "terminal" | "agent";
  onCreate: (data: CanvasNodeData) => void;
  onClose: () => void;
};

export function CreateTerminalDialog({ kind = "terminal", onCreate, onClose }: Props) {
  const { providers } = useAgentsStore((state) => state);
  const form = useForm<ConfigureNodeValues>({
    resolver: zodResolver(configureNodeSchema),
    defaultValues: {
      ...configureNodeDefaults({}, providers),
      provider:
        kind === "agent"
          ? (providers.find((candidate) => candidate.installed)?.id ?? providers[0]?.id ?? null)
          : null,
      title: "",
    },
  });

  return (
    <ConfigDialog
      form={form}
      kind={kind}
      title={kind === "agent" ? "New agent" : "New terminal"}
      description="Create the agent, preset, role, and appearance of this terminal."
      fallbackTitle={kind === "agent" ? "Agent" : "Terminal"}
      actionLabel={kind === "agent" ? "Create agent" : "Create terminal"}
      actionIcon={<Plus />}
      onClose={onClose}
      onSubmit={(data) => {
        onCreate(data);
        toast.success(kind === "agent" ? "Agent created" : "Terminal created");
      }}
    />
  );
}
