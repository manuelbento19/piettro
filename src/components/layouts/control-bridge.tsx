import { useEffect, useRef } from "react";

import { useCanvas } from "@/hooks/use-canvas";
import { createControlNode } from "@/lib/control";
import { errorMessage } from "@/lib/ipc";
import { controlService, type ControlCreateTerminalRequest } from "@/services/control";
import type { CanvasSnapshot } from "@/types/canvas";

type UpdateSnapshot = (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => void;

export function ControlBridge({ workspaceId }: { workspaceId: string | null }) {
  useEffect(() => {
    void controlService.setActiveWorkspace(workspaceId).catch((error) => {
      console.error(errorMessage(error));
    });
  }, [workspaceId]);

  if (workspaceId) return <ActiveCanvasBridge workspaceId={workspaceId} />;
  return <ControlEvents workspaceId={null} snapshot={EMPTY_CANVAS} loading={false} />;
}

function ActiveCanvasBridge({ workspaceId }: { workspaceId: string }) {
  const { snapshot, loading, updateSnapshot } = useCanvas(workspaceId, { persist: false });
  return (
    <ControlEvents
      workspaceId={workspaceId}
      snapshot={snapshot}
      loading={loading}
      updateSnapshot={updateSnapshot}
    />
  );
}

function ControlEvents({
  workspaceId,
  snapshot,
  loading,
  updateSnapshot,
}: {
  workspaceId: string | null;
  snapshot: CanvasSnapshot;
  loading: boolean;
  updateSnapshot?: UpdateSnapshot;
}) {
  const workspaceRef = useRef(workspaceId);
  const snapshotRef = useRef(snapshot);
  const loadingRef = useRef(loading);
  const updateRef = useRef(updateSnapshot);

  useEffect(() => {
    workspaceRef.current = workspaceId;
    snapshotRef.current = snapshot;
    loadingRef.current = loading;
    updateRef.current = updateSnapshot;
  }, [loading, snapshot, updateSnapshot, workspaceId]);

  useEffect(() => {
    let cancelled = false;
    let unlistens: Array<() => void> = [];

    const respondError = (requestId: string, code: string, message: string) => {
      void controlService
        .respond(requestId, { error: { code, message } })
        .catch((error) => console.error(errorMessage(error)));
    };

    const onSnapshot = ({ requestId }: { requestId: string }) => {
      const currentWorkspace = workspaceRef.current;
      if (!currentWorkspace) {
        respondError(requestId, "no_workspace", "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        respondError(requestId, "internal", "the canvas is still loading");
        return;
      }

      void controlService
        .respond(requestId, {
          result: { workspaceId: currentWorkspace, snapshot: snapshotRef.current },
        })
        .catch((error) => console.error(errorMessage(error)));
    };

    const onCreateTerminal = ({ requestId, params }: ControlCreateTerminalRequest) => {
      const currentWorkspace = workspaceRef.current;
      const update = updateRef.current;
      if (!currentWorkspace || !update) {
        respondError(requestId, "no_workspace", "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        respondError(requestId, "internal", "the canvas is still loading");
        return;
      }

      const node = createControlNode(params, snapshotRef.current);
      update((current) => ({ ...current, nodes: [...current.nodes, node] }));
      void controlService
        .respond(requestId, { result: { nodeId: node.id } })
        .catch((error) => console.error(errorMessage(error)));
    };

    void Promise.all([
      controlService.onSnapshot(onSnapshot),
      controlService.onCreateTerminal(onCreateTerminal),
    ])
      .then((stops) => {
        if (cancelled) stops.forEach((stop) => stop());
        else unlistens = stops;
      })
      .catch((error) => console.error(errorMessage(error)));

    return () => {
      cancelled = true;
      unlistens.forEach((stop) => stop());
    };
  }, []);

  return null;
}

const EMPTY_CANVAS: CanvasSnapshot = { nodes: [], edges: [] };
