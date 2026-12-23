import { Crosshair, Map as MapIcon } from "lucide-react";
import {
  Background,
  ControlButton,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useReactFlow,
  type Connection,
  type Edge,
} from "@xyflow/react";

import { useCallback, useMemo, useRef, useState } from "react";

import { CreateTerminalDialog } from "@/components/drawers/canvas/create";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DEFAULT_SIZES } from "@/constants/canvas";
import { useCanvas } from "@/hooks/canvas/use-canvas";
import { useCanvasMutations } from "@/hooks/canvas/use-canvas-mutations";
import { useCanvasNodeFocus } from "@/hooks/canvas/use-canvas-node-focus";
import { useCanvasShortcuts } from "@/hooks/canvas/use-canvas-shortcuts";
import { useCanvasViewport } from "@/hooks/canvas/use-canvas-viewport";
import { useNodeMaximize } from "@/hooks/canvas/use-node-maximize";
import { WorkspacePathContext } from "@/hooks/workspace/use-workspace-path";
import {
  CanvasRole,
  DEFAULT_SPAWN_CENTER,
  nextGridPosition,
  toFlowEdge,
  toFlowNode,
} from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import type { CanvasArmKind, CanvasSnapshot, FlowNode } from "@/types/canvas";
import type { Workspace } from "@/types/workspace";
import { CanvasContextMenu } from "./partials/context-menu";
import { MaximizeBackdrop } from "./partials/maximize-backdrop";
import { nodeTypes } from "./partials/node-registry";
import { CanvasMiniMap } from "./partials/minimap";
import { PromptVaultPopover } from "./partials/prompt-vault";
import { RepositoryPopover } from "./partials/repository";
import { CanvasStats } from "./partials/stats";
import { CanvasToolbar } from "./partials/toolbar";

function CanvasInner({ workspace }: { workspace: Workspace }) {
  const { snapshot, loading, updateSnapshot } = useCanvas(workspace.id);

  if (loading) return null;

  return (
    <WorkspacePathContext.Provider value={workspace.projectPath}>
      <CanvasBoard workspace={workspace} snapshot={snapshot} updateSnapshot={updateSnapshot} />
    </WorkspacePathContext.Provider>
  );
}

function CanvasBoard({
  workspace,
  snapshot,
  updateSnapshot,
}: {
  workspace: Workspace;
  snapshot: CanvasSnapshot;
  updateSnapshot: (update: (snapshot: CanvasSnapshot) => CanvasSnapshot) => void;
}) {
  const { getNodes, screenToFlowPosition } = useReactFlow();
  const boardRef = useRef<HTMLDivElement>(null);
  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);
  const [menuEdgeId, setMenuEdgeId] = useState<string | null>(null);
  const [deleteNodeIds, setDeleteNodeIds] = useState<string[]>([]);
  const [armedKind, setArmedKind] = useState<CanvasArmKind | null>(null);
  const [minimapVisible, setMinimapVisible] = useState(true);
  const [pending, setPending] = useState<{
    kind: "terminal" | "agent";
    position: { x: number; y: number };
  } | null>(null);
  const {
    updateNodes,
    updateEdges,
    onNodesChange,
    onEdgesChange,
    clearSelection,
    selectAll,
    cloneNodes,
    add,
    duplicate,
    remove,
  } = useCanvasMutations(updateSnapshot);
  const { maximized, maximizedRef, restoreView, onNodeDoubleClick } = useNodeMaximize(
    snapshot.nodes,
    clearSelection,
  );
  const nodes = useMemo(
    () =>
      snapshot.nodes.map(toFlowNode).map((node) => {
        if (!maximized) return node;
        if (node.id === maximized.id) {
          return { ...node, zIndex: 50, className: "canvas-node-maximized" };
        }
        return {
          ...node,
          style: { ...node.style, pointerEvents: "none" as const },
          className: "pointer-events-none opacity-0 transition-opacity duration-200",
        };
      }),
    [maximized, snapshot.nodes],
  );
  const edges = useMemo(
    () =>
      snapshot.edges.map(toFlowEdge).map((edge) => (maximized ? { ...edge, hidden: true } : edge)),
    [maximized, snapshot.edges],
  );
  const deleteNodes = useMemo(
    () => nodes.filter((node) => deleteNodeIds.includes(node.id)),
    [deleteNodeIds, nodes],
  );

  const { persistViewport } = useCanvasViewport(workspace, boardRef, maximizedRef);
  useCanvasNodeFocus(updateNodes, updateEdges);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!CanvasRole.canConnect(connection, getNodes(), edges)) return;
      updateEdges((current) => addEdge({ ...connection, id: generateRandomId() }, current));
    },
    [edges, getNodes, updateEdges],
  );

  const removeEdge = useCallback(
    (edgeId: string) => {
      updateEdges((current) => current.filter((edge) => edge.id !== edgeId));
      setMenuEdgeId(null);
    },
    [updateEdges],
  );

  const reverseEdge = useCallback(
    (edgeId: string) => {
      updateEdges((current) => {
        const target = current.find((edge) => edge.id === edgeId);
        if (!target) return current;
        const remaining = current.filter((edge) => edge.id !== edgeId);
        if (
          !CanvasRole.canConnect(
            { source: target.target, target: target.source },
            getNodes(),
            remaining,
          )
        ) {
          return current;
        }
        return [
          ...remaining,
          {
            ...target,
            source: target.target,
            target: target.source,
            sourceHandle: target.targetHandle,
            targetHandle: target.sourceHandle,
          },
        ];
      });
      setMenuEdgeId(null);
    },
    [getNodes, updateEdges],
  );

  const openCreate = (kind: "terminal" | "agent") => {
    const position = nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
    setPending({ kind, position });
  };

  useCanvasShortcuts({
    selectAll,
    cloneNodes,
    clearSelection,
    maximizedRef,
    restoreView,
    armedKind,
    setArmedKind,
    setDeleteNodeIds,
  });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={boardRef}
          className="relative h-full w-full overflow-hidden rounded-md border border-border/70"
        >
          <ReactFlow<FlowNode, Edge>
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDoubleClick={onNodeDoubleClick}
            nodesDraggable={!maximized}
            zoomOnDoubleClick={!maximized}
            maxZoom={maximized ? 4 : 2}
            onMoveEnd={persistViewport}
            onPaneClick={(event) => {
              if (maximized) {
                restoreView();
                return;
              }
              if (!armedKind) return;
              const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
              if (armedKind === "note" || armedKind === "browser") {
                const size = DEFAULT_SIZES[armedKind];
                add(armedKind, { x: point.x - size.width / 2, y: point.y - size.height / 2 });
                setArmedKind(null);
                return;
              }
              const size = DEFAULT_SIZES[armedKind];
              setPending({
                kind: armedKind,
                position: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
              });
              setArmedKind(null);
            }}
            nodeTypes={nodeTypes}
            deleteKeyCode={null}
            onPaneContextMenu={(event) => {
              event.preventDefault();
              if (maximized) return;
              setMenuNodeId(null);
              setMenuEdgeId(null);
              clearSelection();
            }}
            onNodeContextMenu={(event, node) => {
              event.preventDefault();
              setMenuNodeId(node.id);
              setMenuEdgeId(null);
            }}
            onEdgeContextMenu={(event, edge) => {
              event.preventDefault();
              setMenuEdgeId(edge.id);
              setMenuNodeId(null);
              updateEdges((current) =>
                current.map((item) => ({ ...item, selected: item.id === edge.id })),
              );
            }}
            isValidConnection={(connection) => CanvasRole.canConnect(connection, getNodes(), edges)}
          >
            <Background gap={26} size={2} color="var(--canvas-grid)" />
            {maximized && <MaximizeBackdrop />}
            {!maximized && (
              <>
                <Controls showInteractive={false}>
                  <ControlButton
                    className="canvas-minimap-toggle"
                    onClick={() => setMinimapVisible((visible) => !visible)}
                    title={minimapVisible ? "Hide minimap" : "Show minimap"}
                    aria-label={minimapVisible ? "Hide minimap" : "Show minimap"}
                    aria-pressed={minimapVisible}
                  >
                    <MapIcon className="size-3.5" />
                  </ControlButton>
                </Controls>
                {minimapVisible && <CanvasMiniMap />}
                <CanvasToolbar
                  armedKind={armedKind}
                  onSelect={() => {
                    setArmedKind(null);
                    clearSelection();
                  }}
                  onArm={setArmedKind}
                />
                <Panel position="top-right" className="flex items-center gap-2">
                  <RepositoryPopover workspace={workspace} />
                  <PromptVaultPopover />
                </Panel>
                <CanvasStats nodes={nodes.length} edges={edges.length} />
                {armedKind && (
                  <Panel position="bottom-center">
                    <div className="flex items-center gap-2 rounded-full border border-primary/40 bg-popover/90 px-3 py-1.5 text-xs text-muted-foreground shadow-[0_0_30px_-10px_var(--primary)] backdrop-blur">
                      <Crosshair className="size-3.5 text-primary" />
                      Click anywhere to place the {armedKind} · Esc cancels
                    </div>
                  </Panel>
                )}
              </>
            )}
          </ReactFlow>
          {maximized && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[60] flex justify-center">
              <div className="flex items-center gap-2 rounded-full border border-border/60 bg-popover/90 px-3 py-1.5 text-xs text-muted-foreground shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)] backdrop-blur">
                Esc or double-click the header to restore
              </div>
            </div>
          )}
        </div>
      </ContextMenuTrigger>
      <CanvasContextMenu
        edgeId={menuEdgeId}
        nodeId={menuNodeId}
        onReverseEdge={reverseEdge}
        onRemoveEdge={removeEdge}
        onDuplicateNode={duplicate}
        onDeleteNode={(nodeId) => setDeleteNodeIds([nodeId])}
        onAddNote={() => {
          const position = nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
          add("note", position);
        }}
        onAddTerminal={() => openCreate("terminal")}
        onAddBrowser={() => {
          const position = nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
          add("browser", position);
        }}
        onSelectAll={selectAll}
      />

      {pending && (
        <CreateTerminalDialog
          kind={pending.kind}
          onClose={() => setPending(null)}
          onCreate={(data) => {
            add(pending.kind, pending.position, data);
            setPending(null);
          }}
        />
      )}

      {deleteNodes.length > 0 ? (
        <DeleteNodeDialog
          nodes={deleteNodes}
          open
          onOpenChange={(open) => {
            if (!open) setDeleteNodeIds([]);
          }}
          onConfirm={() => {
            remove(deleteNodes.map((node) => node.id));
            setDeleteNodeIds([]);
          }}
        />
      ) : null}
    </ContextMenu>
  );
}

export function CanvasView({ workspace }: { workspace: Workspace }) {
  return (
    <ReactFlowProvider key={workspace.id}>
      <CanvasInner workspace={workspace} />
    </ReactFlowProvider>
  );
}
