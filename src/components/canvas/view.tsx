import {
  ArrowLeftRight,
  Crosshair,
  LoaderCircle,
  type LucideIcon,
  MousePointer2,
  Plus,
  SquareTerminal,
  StickyNote,
  Trash2,
} from "lucide-react";
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type NodeChangeset,
  type NodeProps,
  type Viewport,
} from "@xyflow/react";
import { cn } from "cn";

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useSearchParams } from "react-router-dom";

import { CreateTerminalDialog } from "@/components/drawers/canvas/create";
import { DeleteNodeDialog } from "@/components/drawers/canvas/delete";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { DEFAULT_SIZES } from "@/constants/canvas";
import { useCanvas } from "@/hooks/use-canvas";
import { useDebouncedCallback } from "@/hooks/use-debounce";
import { useKeyboardShortcut } from "@/hooks/use-keyboard";
import {
  CanvasRole,
  DEFAULT_SPAWN_CENTER,
  nextGridPosition,
  setSpawnCenterResolver,
  toCanvasEdge,
  toCanvasNode,
  toFlowEdge,
  toFlowNode,
} from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import * as terminalService from "@/services/terminal";
import * as workspaceService from "@/services/workspace";
import type { CanvasNodeData, CanvasNodeKind, CanvasSnapshot, FlowNode } from "@/types/canvas";
import type { Workspace } from "@/types/workspace";
import { NoteNode } from "./partials/note";
import { PlaceholderNode } from "./partials/placeholder";
import { WorkspacePathContext } from "./workspace-path";

const RealTerminalNode = lazy(() =>
  import("./partials/terminal").then((module) => ({ default: module.TerminalNode })),
);

function TerminalNodeFallback({ kind }: { kind: "terminal" | "agent" }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl border border-border/80 bg-card text-muted-foreground shadow-[0_24px_48px_-32px_rgba(0,0,0,0.9)]">
      <LoaderCircle className="size-5 animate-spin" />
      <span className="text-xs font-medium capitalize">Loading {kind}...</span>
    </div>
  );
}

function TerminalNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider !== undefined || data?.title) {
    return (
      <Suspense fallback={<TerminalNodeFallback kind="terminal" />}>
        <RealTerminalNode {...props} kind="terminal" />
      </Suspense>
    );
  }
  return <PlaceholderNode {...props} kind="terminal" />;
}

function AgentNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider) {
    return (
      <Suspense fallback={<TerminalNodeFallback kind="agent" />}>
        <RealTerminalNode {...props} kind="agent" />
      </Suspense>
    );
  }
  return <PlaceholderNode {...props} kind="agent" />;
}

const nodeTypes = {
  note: NoteNode,
  terminal: TerminalNode,
  agent: AgentNode,
};

function ToolButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-[0_0_22px_-6px_var(--primary)]"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      <Icon className="size-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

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
  const { fitView, getNodes, getViewport, setViewport, screenToFlowPosition } = useReactFlow();
  const [searchParams, setSearchParams] = useSearchParams();
  const boardRef = useRef<HTMLDivElement>(null);
  const focusedNode = useRef(false);
  const [maximized, setMaximized] = useState<{ id: string; viewport: Viewport } | null>(null);
  const maximizedRef = useRef<{ id: string; viewport: Viewport } | null>(null);
  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);
  const [menuEdgeId, setMenuEdgeId] = useState<string | null>(null);
  const [deleteNodeId, setDeleteNodeId] = useState<string | null>(null);
  const [armedKind, setArmedKind] = useState<"terminal" | "note" | null>(null);
  const [pending, setPending] = useState<{
    kind: "terminal" | "agent" | "note";
    position: { x: number; y: number };
  } | null>(null);
  const nodes = useMemo(
    () =>
      snapshot.nodes.map(toFlowNode).map((node) => {
        if (!maximized) return node;
        if (node.id === maximized.id) {
          return { ...node, zIndex: 50, className: "canvas-node-maximized" };
        }
        return {
          ...node,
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
  const deleteNode = deleteNodeId ? (nodes.find((node) => node.id === deleteNodeId) ?? null) : null;

  const updateNodes = useCallback(
    (update: (nodes: FlowNode[]) => FlowNode[]) => {
      updateSnapshot((current) => ({
        ...current,
        nodes: update(current.nodes.map(toFlowNode)).map(toCanvasNode),
      }));
    },
    [updateSnapshot],
  );

  const updateEdges = useCallback(
    (update: (edges: Edge[]) => Edge[]) => {
      updateSnapshot((current) => ({
        ...current,
        edges: update(current.edges.map(toFlowEdge)).map(toCanvasEdge),
      }));
    },
    [updateSnapshot],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<FlowNode>) => {
      updateNodes((current) => changes.applyTo(current));
    },
    [updateNodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      updateEdges((current) => changes.applyTo(current));
    },
    [updateEdges],
  );

  const clearSelection = useCallback(() => {
    updateNodes((current) => current.map((node) => ({ ...node, selected: false })));
    updateEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
  }, [updateEdges, updateNodes]);

  useEffect(() => {
    maximizedRef.current = maximized;
  }, [maximized]);

  const restoreView = useCallback(() => {
    const current = maximizedRef.current;
    if (!current) return;
    maximizedRef.current = null;
    setMaximized(null);
    void setViewport(current.viewport, { duration: 250 });
  }, [setViewport]);

  const onNodeDoubleClick = useCallback(
    (event: ReactMouseEvent, node: FlowNode) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".node-drag-handle")) return;
      if (target.closest("button, a, input, textarea, select, [role='menuitem'], .nodrag")) return;
      event.preventDefault();
      if (maximizedRef.current) {
        restoreView();
        return;
      }
      const next = { id: node.id, viewport: getViewport() };
      clearSelection();
      maximizedRef.current = next;
      setMaximized(next);
    },
    [clearSelection, getViewport, restoreView],
  );

  useEffect(() => {
    if (!maximized) return;
    const node = getNodes().find((candidate) => candidate.id === maximized.id);
    if (!node) {
      restoreView();
      return;
    }
    void fitView({ nodes: [{ id: maximized.id }], padding: { x: "7%", y: "11%" }, duration: 250 });
  }, [fitView, getNodes, maximized, restoreView]);

  useEffect(() => {
    if (!maximized) return;
    if (snapshot.nodes.some((node) => node.id === maximized.id)) return;
    restoreView();
  }, [maximized, restoreView, snapshot.nodes]);

  const cloneNodes = useCallback(
    (source: FlowNode[]) => {
      updateNodes((current) => [
        ...current,
        ...source.map((node) => ({
          ...node,
          id: generateRandomId(),
          position: { x: node.position.x + 40, y: node.position.y + 40 },
          selected: false,
          type: node.type as CanvasNodeKind,
        })),
      ]);
    },
    [updateNodes],
  );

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
  }, [screenToFlowPosition]);

  useEffect(() => {
    if (focusedNode.current) return;
    const nodeId = searchParams.get("node");
    if (!nodeId) return;
    focusedNode.current = true;

    const node = getNodes().find((candidate) => candidate.id === nodeId);
    if (node) {
      updateNodes((current) => current.map((item) => ({ ...item, selected: item.id === nodeId })));
      updateEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
      void fitView({ nodes: [{ id: nodeId }], duration: 300, padding: 0.5 });
    }

    const next = new URLSearchParams(searchParams);
    next.delete("node");
    setSearchParams(next, { replace: true });
  }, [fitView, getNodes, searchParams, setSearchParams, updateEdges, updateNodes]);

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

  const add = (kind: CanvasNodeKind, at?: { x: number; y: number }, data?: CanvasNodeData) => {
    const flowNodes = getNodes();
    const position = at ?? nextGridPosition(flowNodes, DEFAULT_SPAWN_CENTER);
    const id = generateRandomId();
    const nodeData: CanvasNodeData =
      data ??
      (kind === "note"
        ? { title: "", content: "", color: "slate" }
        : { title: kind === "agent" ? "Agent" : "Terminal" });
    const node: FlowNode = {
      id,
      type: kind,
      position,
      data: nodeData,
      width: DEFAULT_SIZES[kind].width,
      height: DEFAULT_SIZES[kind].height,
    };
    updateNodes((current) => [...current, node]);
  };

  const openCreate = (kind: "terminal" | "agent" | "note") => {
    const position = nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
    setPending({ kind, position });
  };

  const duplicate = (id: string) => {
    const node = nodes.find((candidate) => candidate.id === id);
    if (node) cloneNodes([node]);
  };

  const remove = (id: string) => {
    void terminalService.killByNode(id).catch(() => {});
    updateNodes((current) => current.filter((n) => n.id !== id));
    updateEdges((current) => current.filter((e) => e.source !== id && e.target !== id));
  };

  useKeyboardShortcut(
    [
      { meta: true, key: "d" },
      { ctrl: true, key: "d" },
    ],
    () => {
      const selected = getNodes().filter((node) => node.selected) as FlowNode[];
      if (selected.length === 0) return;
      cloneNodes(selected);
    },
    true,
    { ignoreEditable: true },
  );

  useKeyboardShortcut(
    { key: "Escape" },
    () => {
      if (maximizedRef.current) {
        restoreView();
        return;
      }
      if (armedKind) {
        setArmedKind(null);
        return;
      }
      clearSelection();
    },
    true,
    { ignoreEditable: true },
  );

  useKeyboardShortcut(
    [{ key: "Delete" }, { key: "Backspace" }],
    () => {
      const selected = getNodes().filter((node) => node.selected);
      if (selected.length === 1) setDeleteNodeId(selected[0].id);
    },
    true,
    { ignoreEditable: true },
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div ref={boardRef} className="relative h-full w-full border border-border/70 rounded-md">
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
              if (maximized) return;
              if (!armedKind) return;
              const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
              if (armedKind === "note") {
                const size = DEFAULT_SIZES["note"];
                add("note", { x: point.x - size.width / 2, y: point.y - size.height / 2 });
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
            {!maximized && (
              <>
                <Background gap={26} size={2} color="var(--canvas-grid)" />
                <Controls showInteractive={false} />
                <Panel position="top-center">
                  <div className="flex items-center gap-0.5 rounded-xl border border-border/70 bg-popover/80 p-1 shadow-[0_24px_48px_-30px_rgba(0,0,0,0.85)] backdrop-blur-xl">
                    <ToolButton
                      icon={MousePointer2}
                      label="Select"
                      active={!armedKind}
                      onClick={() => {
                        setArmedKind(null);
                        clearSelection();
                      }}
                    />
                    <ToolButton
                      icon={StickyNote}
                      label="Note"
                      active={armedKind === "note"}
                      onClick={() => setArmedKind("note")}
                    />
                    <ToolButton
                      icon={SquareTerminal}
                      label="Terminal"
                      active={armedKind === "terminal"}
                      onClick={() => setArmedKind("terminal")}
                    />
                  </div>
                </Panel>
                <Panel position="bottom-right">
                  <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-popover/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground backdrop-blur">
                    <span>{nodes.length} nodes</span>
                    <span className="text-border">·</span>
                    <span>{edges.length} links</span>
                  </div>
                </Panel>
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
      <ContextMenuContent>
        {menuEdgeId ? (
          <>
            <ContextMenuItem onSelect={() => reverseEdge(menuEdgeId)}>
              <ArrowLeftRight /> Reverse
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onSelect={() => removeEdge(menuEdgeId)}>
              <Trash2 /> Delete edge
            </ContextMenuItem>
          </>
        ) : menuNodeId ? (
          <>
            <ContextMenuItem onSelect={() => duplicate(menuNodeId)}>
              <Plus /> Duplicate
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onSelect={() => setDeleteNodeId(menuNodeId)}>
              <Trash2 /> Delete
            </ContextMenuItem>
          </>
        ) : (
          <>
            <ContextMenuItem
              onSelect={() => {
                const position = nextGridPosition(getNodes(), DEFAULT_SPAWN_CENTER);
                add("note", position);
              }}
            >
              <StickyNote /> Add Note
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => openCreate("terminal")}>
              <SquareTerminal /> Add Terminal
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>

      {pending && pending.kind !== "note" && (
        <CreateTerminalDialog
          kind={pending.kind}
          onClose={() => setPending(null)}
          onCreate={(data) => {
            add(pending.kind, pending.position, data);
            setPending(null);
          }}
        />
      )}

      {deleteNode ? (
        <DeleteNodeDialog
          node={deleteNode}
          open
          onOpenChange={(open) => {
            if (!open) setDeleteNodeId(null);
          }}
          onConfirm={() => {
            remove(deleteNode.id);
            setDeleteNodeId(null);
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
