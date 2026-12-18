import { useCallback, useEffect, useRef, useState } from "react";

import { useDebouncedCallback } from "@/hooks/ui/use-debounce";
import { useLatest } from "@/hooks/ui/use-latest";
import { reportError } from "@/lib/ipc";
import * as canvasService from "@/services/canvas";
import { getSnapshot, updateSnapshotInState, useCanvasStore, withSnapshot } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";

interface Baseline {
  workspaceId: string;
  snapshot: CanvasSnapshot;
}

const loads = new Map<string, Promise<CanvasSnapshot>>();

function loadCanvas(workspaceId: string): Promise<CanvasSnapshot> {
  let pending = loads.get(workspaceId);
  if (!pending) {
    pending = canvasService.load(workspaceId).finally(() => {
      loads.delete(workspaceId);
    });
    loads.set(workspaceId, pending);
  }
  return pending;
}

export function useCanvas(workspaceId: string, options: { persist?: boolean } = {}) {
  const persistEnabled = options.persist ?? true;
  const { state, setState } = useCanvasStore();
  const setStateRef = useLatest(setState);
  const snapshot = getSnapshot(state, workspaceId);
  const snapshotRef = useRef(snapshot);
  const baselineRef = useRef<Baseline | null>(null);
  const hasSnapshot = Boolean(state?.snapshots[workspaceId]);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = !hasSnapshot && loadedId !== workspaceId;

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (hasSnapshot) {
      baselineRef.current = { workspaceId, snapshot: snapshotRef.current };
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const loaded = await loadCanvas(workspaceId);
        if (cancelled) return;
        baselineRef.current = { workspaceId, snapshot: loaded };
        setStateRef.current((prev) => withSnapshot(prev, workspaceId, loaded));
      } catch (error) {
        if (!cancelled) reportError(error, "canvas-load");
      } finally {
        if (!cancelled) setLoadedId(workspaceId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hasSnapshot, setStateRef, workspaceId]);

  const persistSnapshot = useCallback(() => {
    if (!persistEnabled) return;

    const current = snapshotRef.current;
    const baseline = baselineRef.current;
    if (baseline?.workspaceId === workspaceId && baseline.snapshot === current) return;

    void canvasService
      .save(workspaceId, current)
      .then(() => {
        if (snapshotRef.current === current) {
          baselineRef.current = { workspaceId, snapshot: current };
        }
      })
      .catch((error) => {
        reportError(error, "canvas-save");
      });
  }, [persistEnabled, workspaceId]);

  const scheduleSave = useDebouncedCallback(persistSnapshot, 400);

  useEffect(() => {
    if (!persistEnabled || loading) return;

    const baseline = baselineRef.current;
    if (!baseline || baseline.workspaceId !== workspaceId) {
      baselineRef.current = { workspaceId, snapshot };
      return;
    }
    if (baseline.snapshot === snapshot) return;
    scheduleSave();
  }, [loading, persistEnabled, scheduleSave, snapshot, workspaceId]);

  useEffect(() => {
    if (!persistEnabled) return;
    return () => {
      persistSnapshot();
    };
  }, [persistEnabled, persistSnapshot]);

  const updateSnapshot = useCallback(
    (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => {
      setStateRef.current((prev) => updateSnapshotInState(prev, workspaceId, update));
      const next = getSnapshot(useCanvasStore.getState(), workspaceId);
      snapshotRef.current = next;
      return next;
    },
    [setStateRef, workspaceId],
  );

  return { snapshot, loading, updateSnapshot };
}
