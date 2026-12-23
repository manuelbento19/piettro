import { type RefObject, useEffect } from "react";
import { useReactFlow } from "@xyflow/react";

import { DEFAULT_SIZES } from "@/constants/canvas";
import { useDebouncedCallback } from "@/hooks/ui/use-debounce";
import { setSpawnCenterResolver } from "@/lib/canvas";
import * as workspaceService from "@/services/workspace";
import type { Workspace } from "@/types/workspace";

export function useCanvasViewport(
  workspace: Workspace,
  boardRef: RefObject<HTMLDivElement | null>,
  maximizedRef: { readonly current: unknown },
) {
  const { getViewport, setViewport, screenToFlowPosition } = useReactFlow();

  useEffect(() => {
    void setViewport(
      {
        x: workspace.viewportX,
        y: workspace.viewportY,
        zoom: workspace.viewportZoom || 1,
      },
      { duration: 0 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSpawnCenterResolver(() => {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const point = screenToFlowPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
      const size = DEFAULT_SIZES.agent;
      return { x: point.x - size.width / 2, y: point.y - size.height / 2 };
    });
    return () => setSpawnCenterResolver(null);
  }, [boardRef, screenToFlowPosition]);

  const persistViewport = useDebouncedCallback(() => {
    if (maximizedRef.current) return;
    const viewport = getViewport();
    void workspaceService.setViewport({
      id: workspace.id,
      x: viewport.x,
      y: viewport.y,
      zoom: viewport.zoom,
    });
  }, 400);

  return { persistViewport };
}
