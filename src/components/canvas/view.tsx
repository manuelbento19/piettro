import {
  ArrowLeftRight,
  Crosshair,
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
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { CreateTerminalDialog } from "@/components/drawers/canvas/create";
import { Button } from "@/components/ui/button";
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
  nextGridPosition,
  setSpawnCenterResolver,
  toCanvasEdge,
  toCanvasNode,
  toFlowEdge,
  toFlowNode,
} from "@/lib/canvas";
import { generateRandomId } from "@/lib/utils";
import * as workspaceService from "@/services/workspace";
import type { CanvasNodeData, CanvasNodeKind, CanvasSnapshot, FlowNode } from "@/types/canvas";
import type { Workspace } from "@/types/workspace";
import { NoteNode } from "./partials/note";
import { PlaceholderNode } from "./partials/placeholder";
import { TerminalNode as RealTerminalNode } from "./partials/terminal";
import { WorkspacePathContext } from "./workspace-path";

function TerminalNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider !== undefined || data?.title) {
    return <RealTerminalNode {...props} kind="terminal" />;
  }
  return <PlaceholderNode {...props} kind="terminal" />;
}

function AgentNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider) {
    return <RealTerminalNode {...props} kind="agent" />;
  }
  return <PlaceholderNode {...props} kind="agent" />;
}

const nodeTypes = {
  note: NoteNode,
  terminal: TerminalNode,
  agent: AgentNode,
};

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
  const nodes = useMemo(() => snapshot.nodes.map(toFlowNode), [snapshot.nodes]);
  const edges = useMemo(() => snapshot.edges.map(toFlowEdge), [snapshot.edges]);
  const { fitView, getNodes, getViewport, setViewport, screenToFlowPosition } = useReactFlow();
  const [searchParams, setSearchParams] = useSearchParams();
  const boardRef = useRef<HTMLDivElement>(null);
  const focusedNode = useRef(false);
  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);
  const [menuEdgeId, setMenuEdgeId] = useState<string | null>(null);
  const [armedKind, setArmedKind] = useState<"terminal" | "note" | null>(null);
  const [pending, setPending] = useState<{
    kind: "terminal" | "agent" | "note";
    position: { x: number; y: number };
  } | null>(null);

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
    (changes: NodeChange<FlowNode>[]) => {
      updateNodes((current) => applyNodeChanges(changes, current));
    },
    [updateNodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => {
      updateEdges((current) => applyEdgeChanges(changes, current));
    },
    [updateEdges],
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
    const position = at ?? nextGridPosition(flowNodes, { x: 320, y: 200 });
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
    const position = nextGridPosition(getNodes(), { x: 320, y: 200 });
    setPending({ kind, position });
  };

  const duplicate = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    const newId = generateRandomId();
    const dup: FlowNode = {
      ...node,
      id: newId,
      position: { x: node.position.x + 40, y: node.position.y + 40 },
      selected: false,
    };
    updateNodes((current) => [...current, dup]);
  };

  const remove = (id: string) => {
    updateNodes((current) => current.filter((n) => n.id !== id));
    updateEdges((current) => current.filter((e) => e.source !== id && e.target !== id));
  };

  const isTyping = () => {
    const target = document.activeElement as HTMLElement | null;
    const tag = target?.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
  };

  useKeyboardShortcut(
    [
      { meta: true, key: "d" },
      { ctrl: true, key: "d" },
    ],
    () => {
      if (isTyping()) return;
      const flowNodes = getNodes();
      const selected = flowNodes.filter((n) => n.selected);
      if (selected.length === 0) return;
      const clones: FlowNode[] = selected.map((node) => ({
        ...node,
        id: generateRandomId(),
        position: { x: node.position.x + 40, y: node.position.y + 40 },
        selected: false,
        type: node.type as CanvasNodeKind,
      }));
      updateNodes((current) => [...current, ...clones]);
    },
    true,
  );

  useKeyboardShortcut(
    { key: "Escape" },
    () => {
      if (isTyping()) return;
      if (armedKind) {
        setArmedKind(null);
        return;
      }
      updateNodes((current) => current.map((n) => ({ ...n, selected: false })));
      updateEdges((current) => current.map((e) => ({ ...e, selected: false })));
    },
    true,
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div ref={boardRef} className="h-full w-full">
          <ReactFlow<FlowNode, Edge>
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onMoveEnd={persistViewport}
            onPaneClick={(event) => {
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
            onPaneContextMenu={(event) => {
              event.preventDefault();
              setMenuNodeId(null);
              setMenuEdgeId(null);
              updateNodes((current) => current.map((n) => ({ ...n, selected: false })));
              updateEdges((current) => current.map((e) => ({ ...e, selected: false })));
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
            <Background />
            <Controls />
            <Panel
              position="top-left"
              className="flex items-center gap-1.5 rounded-lg border bg-card/80 p-1 shadow-sm backdrop-blur"
            >
              <Button size="sm" variant="ghost" onClick={() => setArmedKind("note")}>
                <StickyNote /> Note
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setArmedKind("terminal")}>
                <SquareTerminal /> Terminal
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setArmedKind(null);
                  updateNodes((current) => current.map((n) => ({ ...n, selected: false })));
                  updateEdges((current) => current.map((e) => ({ ...e, selected: false })));
                }}
              >
                <MousePointer2 /> Select
              </Button>
            </Panel>
            {armedKind && (
              <Panel position="bottom-center">
                <div className="flex items-center gap-2 rounded-full border bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur">
                  <Crosshair className="size-3.5" />
                  Click anywhere to place the {armedKind} · Esc cancels
                </div>
              </Panel>
            )}
          </ReactFlow>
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
            <ContextMenuItem variant="destructive" onSelect={() => remove(menuNodeId)}>
              <Plus className="rotate-45" /> Delete
            </ContextMenuItem>
          </>
        ) : (
          <>
            <ContextMenuItem
              onSelect={() => {
                const position = nextGridPosition(getNodes(), { x: 320, y: 200 });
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
