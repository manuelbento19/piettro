import { Bot, Plus, SquareTerminal, StickyNote } from "lucide-react";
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
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { useEffect, useState } from "react";

import { addNode, saveCanvasSnapshot } from "@/actions/canvas";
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
import { NoteNode } from "./partials/note";
import { PlaceholderNode } from "./partials/placeholder";

const nodeTypes = {
  note: NoteNode,
  terminal: (props: NodeProps<FlowNode>) => <PlaceholderNode {...props} kind="terminal" />,
  agent: (props: NodeProps<FlowNode>) => <PlaceholderNode {...props} kind="agent" />,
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
  const { getNodes } = useReactFlow();
  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const flowNodes = getNodes();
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
        viewport: undefined,
      };
      saveCanvasSnapshot(setState, workspace.id, snap);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [nodes, edges, getNodes, setState, workspace.id]);

  const onConnect = (connection: Connection) => {
    const flowNodes = getNodes();
    if (!CanvasRole.canConnect(connection, flowNodes, edges)) return;
    setEdges((eds) => addEdge({ ...connection, id: generateRandomId() }, eds));
  };

  const add = (kind: CanvasNodeKind) => {
    const flowNodes = getNodes();
    const center = { x: 320, y: 200 };
    const position = nextGridPosition(flowNodes, center);
    const id = generateRandomId();
    const data: CanvasNodeData =
      kind === "note"
        ? { title: "", content: "", color: "slate" }
        : { title: kind === "agent" ? "Agent" : "Terminal" };
    const node: FlowNode = {
      id,
      type: kind,
      position,
      data,
      style: { width: DEFAULT_SIZES[kind].width, height: DEFAULT_SIZES[kind].height },
    };
    setNodes((nds) => [...nds, node]);
    addNode(setState, workspace.id, {
      id,
      type: kind,
      position,
      data,
      width: DEFAULT_SIZES[kind].width,
      height: DEFAULT_SIZES[kind].height,
    });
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
            nodeTypes={nodeTypes}
            fitView
            onPaneContextMenu={(event) => {
              event.preventDefault();
              setMenuNodeId(null);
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
              <Button size="sm" variant="ghost" onClick={() => add("note")}>
                <StickyNote /> Note
              </Button>
              <Button size="sm" variant="ghost" onClick={() => add("terminal")}>
                <SquareTerminal /> Terminal
              </Button>
              <Button size="sm" variant="ghost" onClick={() => add("agent")}>
                <Bot /> Agent
              </Button>
            </Panel>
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
            <ContextMenuItem onSelect={() => add("note")}>
              <StickyNote /> Add Note
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => add("terminal")}>
              <SquareTerminal /> Add Terminal
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => add("agent")}>
              <Bot /> Add Agent
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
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
