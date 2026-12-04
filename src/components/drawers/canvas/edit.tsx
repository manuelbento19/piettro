import { Check } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useReactFlow } from "@xyflow/react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfigDialog } from "@/components/drawers/canvas/partials/config-dialog";
import { configureNodeDefaults, configureNodeSchema } from "@/schemas/canvas";
import { useAgentsStore } from "@/stores/agents";
import type { ConfigureNodeValues } from "@/schemas/canvas";
import type { CanvasNodeData } from "@/types/canvas";

type Props = {
  nodeId: string;
  kind?: "terminal" | "agent";
  data: CanvasNodeData;
  onClose: () => void;
};

export function EditTerminalDialog({ nodeId, kind = "terminal", data, onClose }: Props) {
  const { updateNodeData } = useReactFlow();
  const { providers } = useAgentsStore((state) => state);
  const form = useForm<ConfigureNodeValues>({
    resolver: zodResolver(configureNodeSchema),
    defaultValues: configureNodeDefaults(data, providers),
  });

  return (
    <ConfigDialog
      form={form}
      kind={kind}
      title={kind === "agent" ? "Configure agent" : "Configure terminal"}
      description="Configure the agent, preset, role, and appearance of this terminal."
      fallbackTitle="Terminal"
      actionLabel="Save changes"
      actionIcon={<Check />}
      onClose={onClose}
      onSubmit={(payload) => {
        updateNodeData(nodeId, payload);
        toast.success(kind === "agent" ? "Agent updated" : "Terminal updated");
        onClose();
      }}
    />
  );
}
