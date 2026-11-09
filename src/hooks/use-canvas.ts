import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/ipc";
import { canvasService } from "@/services/canvas";
import { getSnapshot, useCanvasStore } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";

export function useCanvas(workspaceId: string) {
  const { state, setState } = useCanvasStore();
  const setStateRef = useRef(setState);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = loadedId !== workspaceId;

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const snapshot = await canvasService.load(workspaceId);
        if (cancelled) return;
        setStateRef.current((prev) => ({
          ...(prev ?? { snapshots: {} }),
          snapshots: { ...(prev?.snapshots ?? {}), [workspaceId]: snapshot },
        }));
      } catch (error) {
        if (!cancelled) console.error(errorMessage(error));
      } finally {
        if (!cancelled) setLoadedId(workspaceId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const save = useCallback(
    async (snapshot: CanvasSnapshot) => {
      try {
        await canvasService.save(workspaceId, snapshot);
        setStateRef.current((prev) => ({
          ...(prev ?? { snapshots: {} }),
          snapshots: { ...(prev?.snapshots ?? {}), [workspaceId]: snapshot },
        }));
      } catch (error) {
        console.error(errorMessage(error));
      }
    },
    [workspaceId],
  );

  return { snapshot: getSnapshot(state, workspaceId), loading, save };
}
