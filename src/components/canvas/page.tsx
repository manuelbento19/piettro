import { CanvasView } from "@/components/canvas/view";
import { useWorkspaceOutlet } from "@/hooks/use-workspace-outlet";

export function CanvasPage() {
  const { workspace } = useWorkspaceOutlet();

  return <CanvasView workspace={workspace} />;
}
