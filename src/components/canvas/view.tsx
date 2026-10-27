import { Crosshair, MousePointer2, Plus, SquareTerminal, StickyNote } from "lucide-react";
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeProps,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { useEffect, useState } from "react";

import { addNode, saveCanvasSnapshot } from "@/actions/canvas";
import { CreateTerminalDialog } from "@/components/drawers/canvas/create";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { getSnapshot, useCanvasStore } from "@/stores/canvas";
import type { CanvasNodeData, CanvasNodeKind, CanvasSnapshot, FlowNode } from "@/types/canvas";
import type { Workspace } from "@/types/workspace";
import { DEFAULT_SIZES } from "@/constants/canvas";
import { generateRandomId } from "@/lib/utils";
import { CanvasRole, nextGridPosition } from "@/lib/canvas";
import { useKeyboardShortcut } from "@/hooks/use-keyboard";
import { useDebouncedCallback } from "@/hooks/use-debounce";
import { NoteNode } from "./partials/note";
import { PlaceholderNode } from "./partials/placeholder";
import { TerminalNode as RealTerminalNode } from "./partials/terminal";

function TerminalNode(props: NodeProps<FlowNode>) {
  const data = props.data;
  if (data?.provider !== undefined || data?.title || data?.command) {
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
  const { state, setState } = useCanvasStore();
  const snapshot = getSnapshot(state, workspace.id);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(
    snapshot.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
      style: {
        width: node.width ?? DEFAULT_SIZES[node.type].width,
        height: node.height ?? DEFAULT_SIZES[node.type].height,
      },
    })),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    (snapshot.edges ?? []).map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
    })),
  );
  const { getNodes, getViewport, setViewport, fitView, screenToFlowPosition } = useReactFlow();
  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);
  const [armedKind, setArmedKind] = useState<"terminal" | "note" | null>(null);
  const [pending, setPending] = useState<{
    kind: "terminal" | "agent" | "note";
    position: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    const vp = snapshot.viewport;
    if (vp) {
      void setViewport(vp as Viewport, { duration: 0 });
    } else {
      void fitView({ padding: 0.2, duration: 0 });
    }
    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.id]);

  const persistSnapshot = useDebouncedCallback(() => {
    const flowNodes = getNodes();
    const v = getViewport();
    const snap: CanvasSnapshot = {
      nodes: flowNodes.map((node) => ({
        id: node.id,
        type: node.type as CanvasNodeKind,
        position: node.position,
        data: node.data as CanvasNodeData,
        width: typeof node.style?.width === "number" ? node.style.width : undefined,
        height: typeof node.style?.height === "number" ? node.style.height : undefined,
      })),
      edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
      viewport: { x: v.x, y: v.y, zoom: v.zoom },
    };
    saveCanvasSnapshot(setState, workspace.id, snap);
  }, 400);

  useEffect(() => {
    persistSnapshot();
  }, [nodes, edges, persistSnapshot]);

  const onConnect = (connection: Connection) => {
    const flowNodes = getNodes();
    if (!CanvasRole.canConnect(connection, flowNodes, edges)) return;
    setEdges((eds) => addEdge({ ...connection, id: generateRandomId() }, eds));
  };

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
      style: { width: DEFAULT_SIZES[kind].width, height: DEFAULT_SIZES[kind].height },
    };
    setNodes((nds) => [...nds, node]);
    addNode(setState, workspace.id, {
      id,
      type: kind,
      position,
      data: nodeData,
      width: DEFAULT_SIZES[kind].width,
      height: DEFAULT_SIZES[kind].height,
    });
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
    setNodes((nds) => [...nds, dup]);
  };

  const remove = (id: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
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
      setNodes((nds) => [...nds, ...clones]);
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
      setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
    },
    true,
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="h-full w-full">
          <ReactFlow<FlowNode, Edge>
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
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
            fitView
            onPaneContextMenu={(event) => {
              event.preventDefault();
              setMenuNodeId(null);
              setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
              setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
            }}
            onNodeContextMenu={(event, node) => {
              event.preventDefault();
              setMenuNodeId(node.id);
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
                  setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
                  setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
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
        {menuNodeId ? (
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
    <ReactFlowProvider>
      <CanvasInner workspace={workspace} />
    </ReactFlowProvider>
  );
}
