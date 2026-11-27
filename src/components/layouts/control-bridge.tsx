import { useEffect, useRef } from "react";

import { useCanvas } from "@/hooks/use-canvas";
import { IPC_ERROR_CODES, errorMessage } from "@/lib/ipc";
import { applyControlNote, createControlEdge, createControlNode } from "@/lib/control";
import {
  controlService,
  type ControlCreateEdgeRequest,
  type ControlCreateTerminalRequest,
  type ControlDeleteEdgeRequest,
  type ControlNoteRequest,
  type ControlSnapshotRequest,
} from "@/services/control";
import { canvasService } from "@/services/canvas";
import { EMPTY_CANVAS } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";

type UpdateSnapshot = (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => CanvasSnapshot;

export function ControlBridge({ workspaceId }: { workspaceId: string | null }) {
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

    const respondError = async (requestId: string, code: string, message: string) => {
      try {
        await controlService.respond(requestId, { error: { code, message } });
      } catch (error) {
        console.error(errorMessage(error));
      }
    };

    const matchesWorkspace = (requestId: string, requestedWorkspace: string) => {
      const currentWorkspace = workspaceRef.current;
      if (!currentWorkspace) {
        void respondError(requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return null;
      }
      if (requestedWorkspace.trim() !== currentWorkspace) {
        void respondError(
          requestId,
          IPC_ERROR_CODES.workspaceMismatch,
          "the request workspace does not match the open workspace",
        );
        return null;
      }
      return currentWorkspace;
    };

    const onSnapshot = ({ requestId, workspaceId: requestedWorkspace }: ControlSnapshotRequest) => {
      const currentWorkspace = matchesWorkspace(requestId, requestedWorkspace);
      if (!currentWorkspace) return;
      if (loadingRef.current) {
        void respondError(requestId, IPC_ERROR_CODES.internal, "the canvas is still loading");
        return;
      }

      void controlService
        .respond(requestId, {
          result: { workspaceId: currentWorkspace, snapshot: snapshotRef.current },
        })
        .catch((error) => console.error(errorMessage(error)));
    };

    const onCreateTerminal = async ({
      requestId,
      workspaceId: requestedWorkspace,
      params,
    }: ControlCreateTerminalRequest) => {
      const currentWorkspace = matchesWorkspace(requestId, requestedWorkspace);
      if (!currentWorkspace) return;
      const update = updateRef.current;
      if (!update) {
        await respondError(requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        await respondError(requestId, IPC_ERROR_CODES.internal, "the canvas is still loading");
        return;
      }

      try {
        const node = createControlNode(params, snapshotRef.current);
        const next = update((current) => ({ ...current, nodes: [...current.nodes, node] }));
        await canvasService.save(currentWorkspace, next);
        await controlService.respond(requestId, {
          result: { workspaceId: currentWorkspace, nodeId: node.id },
        });
      } catch (error) {
        console.error(errorMessage(error));
        await respondError(requestId, IPC_ERROR_CODES.internal, errorMessage(error));
      }
    };

    const onCreateEdge = async ({
      requestId,
      workspaceId: requestedWorkspace,
      params,
    }: ControlCreateEdgeRequest) => {
      const currentWorkspace = matchesWorkspace(requestId, requestedWorkspace);
      if (!currentWorkspace) return;
      const update = updateRef.current;
      if (!update) {
        await respondError(requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        await respondError(requestId, IPC_ERROR_CODES.internal, "the canvas is still loading");
        return;
      }

      try {
        const edge = createControlEdge(params, snapshotRef.current);
        if (!edge) {
          await respondError(requestId, IPC_ERROR_CODES.invalidInput, "invalid edge endpoints");
          return;
        }
        const next = update((current) => ({ ...current, edges: [...current.edges, edge] }));
        await canvasService.save(currentWorkspace, next);
        await controlService.respond(requestId, {
          result: { workspaceId: currentWorkspace, edge },
        });
      } catch (error) {
        console.error(errorMessage(error));
        await respondError(requestId, IPC_ERROR_CODES.internal, errorMessage(error));
      }
    };

    const onDeleteEdge = async ({
      requestId,
      workspaceId: requestedWorkspace,
      edgeId,
    }: ControlDeleteEdgeRequest) => {
      const currentWorkspace = matchesWorkspace(requestId, requestedWorkspace);
      if (!currentWorkspace) return;
      const update = updateRef.current;
      if (!update) {
        await respondError(requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        await respondError(requestId, IPC_ERROR_CODES.internal, "the canvas is still loading");
        return;
      }
      if (!snapshotRef.current.edges.some((edge) => edge.id === edgeId)) {
        await respondError(requestId, IPC_ERROR_CODES.invalidInput, "edge not found");
        return;
      }

      try {
        const next = update((current) => ({
          ...current,
          edges: current.edges.filter((edge) => edge.id !== edgeId),
        }));
        await canvasService.save(currentWorkspace, next);
        await controlService.respond(requestId, {
          result: { workspaceId: currentWorkspace, edgeId },
        });
      } catch (error) {
        console.error(errorMessage(error));
        await respondError(requestId, IPC_ERROR_CODES.internal, errorMessage(error));
      }
    };

    const onNote = async ({
      requestId,
      workspaceId: requestedWorkspace,
      op,
      params,
    }: ControlNoteRequest) => {
      const currentWorkspace = matchesWorkspace(requestId, requestedWorkspace);
      if (!currentWorkspace) return;
      const update = updateRef.current;
      if (!update) {
        await respondError(requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        await respondError(requestId, IPC_ERROR_CODES.internal, "the canvas is still loading");
        return;
      }

      try {
        let outcome: ReturnType<typeof applyControlNote> | undefined;
        if (op === "list" || op === "get") {
          outcome = applyControlNote(op, params, snapshotRef.current);
        } else {
          const next = update((current) => {
            outcome = applyControlNote(op, params, current);
            return outcome.snapshot;
          });
          await canvasService.save(currentWorkspace, next);
        }
        const applied = outcome ?? applyControlNote(op, params, snapshotRef.current);
        if (applied.error) {
          await respondError(requestId, IPC_ERROR_CODES.invalidInput, applied.error);
          return;
        }
        const result =
          op === "list"
            ? { workspaceId: currentWorkspace, notes: applied.result }
            : { workspaceId: currentWorkspace, note: applied.result };
        await controlService.respond(requestId, { result });
      } catch (error) {
        console.error(errorMessage(error));
        await respondError(requestId, IPC_ERROR_CODES.internal, errorMessage(error));
      }
    };

    void Promise.all([
      controlService.onSnapshot(onSnapshot),
      controlService.onCreateTerminal((request) => void onCreateTerminal(request)),
      controlService.onCreateEdge((request) => void onCreateEdge(request)),
      controlService.onDeleteEdge((request) => void onDeleteEdge(request)),
      controlService.onNote((request) => void onNote(request)),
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
