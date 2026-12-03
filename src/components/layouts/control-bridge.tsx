import { useEffect, useRef } from "react";

import { useCanvas } from "@/hooks/use-canvas";
import { IPC_ERROR_CODES, errorMessage, reportError } from "@/lib/ipc";
import { applyControlNote, createControlEdge, createControlNode } from "@/lib/control";
import * as controlService from "@/services/control";
import type {
  ControlCreateEdgeRequest,
  ControlCreateTerminalRequest,
  ControlDeleteEdgeRequest,
  ControlNoteRequest,
  ControlSnapshotRequest,
} from "@/services/control";
import * as canvasService from "@/services/canvas";
import { EMPTY_CANVAS } from "@/stores/canvas";
import type { CanvasSnapshot } from "@/types/canvas";

type UpdateSnapshot = (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => CanvasSnapshot;

class ControlBridgeError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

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
        reportError(error, "control-respond");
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

    const withRequest = async <T extends { requestId: string; workspaceId: string }>(
      request: T,
      handler: (workspaceId: string, update: UpdateSnapshot) => Promise<Record<string, unknown>>,
    ) => {
      const currentWorkspace = matchesWorkspace(request.requestId, request.workspaceId);
      if (!currentWorkspace) return;
      const update = updateRef.current;
      if (!update) {
        await respondError(request.requestId, IPC_ERROR_CODES.noWorkspace, "no workspace is open");
        return;
      }
      if (loadingRef.current) {
        await respondError(
          request.requestId,
          IPC_ERROR_CODES.internal,
          "the canvas is still loading",
        );
        return;
      }

      try {
        const result = await handler(currentWorkspace, update);
        await controlService.respond(request.requestId, {
          result: { workspaceId: currentWorkspace, ...result },
        });
      } catch (error) {
        if (error instanceof ControlBridgeError) {
          await respondError(request.requestId, error.code, error.message);
          return;
        }
        reportError(error, "control-request");
        await respondError(request.requestId, IPC_ERROR_CODES.internal, errorMessage(error));
      }
    };

    const saveSnapshot = async (
      currentWorkspace: string,
      update: UpdateSnapshot,
      mutate: (snapshot: CanvasSnapshot) => CanvasSnapshot,
    ) => {
      const next = update(mutate);
      await canvasService.save(currentWorkspace, next);
      return next;
    };

    const onSnapshot = (request: ControlSnapshotRequest) => {
      void withRequest(request, async () => ({ snapshot: snapshotRef.current }));
    };

    const onCreateTerminal = (request: ControlCreateTerminalRequest) => {
      void withRequest(request, async (currentWorkspace, update) => {
        const node = createControlNode(request.params ?? {}, snapshotRef.current);
        await saveSnapshot(currentWorkspace, update, (current) => ({
          ...current,
          nodes: [...current.nodes, node],
        }));
        return { nodeId: node.id };
      });
    };

    const onCreateEdge = (request: ControlCreateEdgeRequest) => {
      void withRequest(request, async (currentWorkspace, update) => {
        const edge = createControlEdge(request.params, snapshotRef.current);
        if (!edge) {
          throw new ControlBridgeError(IPC_ERROR_CODES.invalidInput, "invalid edge endpoints");
        }
        await saveSnapshot(currentWorkspace, update, (current) => ({
          ...current,
          edges: [...current.edges, edge],
        }));
        return { edge };
      });
    };

    const onDeleteEdge = (request: ControlDeleteEdgeRequest) => {
      void withRequest(request, async (currentWorkspace, update) => {
        if (!snapshotRef.current.edges.some((edge) => edge.id === request.edgeId)) {
          throw new ControlBridgeError(IPC_ERROR_CODES.invalidInput, "edge not found");
        }
        await saveSnapshot(currentWorkspace, update, (current) => ({
          ...current,
          edges: current.edges.filter((edge) => edge.id !== request.edgeId),
        }));
        return { edgeId: request.edgeId };
      });
    };

    const onNote = (request: ControlNoteRequest) => {
      void withRequest(request, async (currentWorkspace, update) => {
        const outcome = applyControlNote(request.op, request.params, snapshotRef.current);
        if (outcome.error) {
          throw new ControlBridgeError(IPC_ERROR_CODES.invalidInput, outcome.error);
        }
        if (outcome.changed) {
          await saveSnapshot(currentWorkspace, update, () => outcome.snapshot);
        }
        return request.op === "list" ? { notes: outcome.result } : { note: outcome.result };
      });
    };

    void Promise.all([
      controlService.onSnapshot(onSnapshot),
      controlService.onCreateTerminal(onCreateTerminal),
      controlService.onCreateEdge(onCreateEdge),
      controlService.onDeleteEdge(onDeleteEdge),
      controlService.onNote(onNote),
    ])
      .then((stops) => {
        if (cancelled) stops.forEach((stop) => stop());
        else unlistens = stops;
      })
      .catch((error) => reportError(error, "control-listen"));

    return () => {
      cancelled = true;
      unlistens.forEach((stop) => stop());
    };
  }, []);

  return null;
}
