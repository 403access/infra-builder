import { createContext, useContext, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import { AlertTriangle, CircleAlert } from 'lucide-react';
import type { ComponentDefinition, ComponentCategory } from '@infra-builder/core';
import { cn, useTheme } from '@infra-builder/ui';
import { useBuilderStore } from '../../stores/builder';
import { ComponentIcon, categoryColors } from './icons';

export interface NodeDiagnostics {
  errors: number;
  warnings: number;
}

interface ComponentContextValue {
  definitions: Map<string, ComponentDefinition>;
  diagnostics: Map<string, NodeDiagnostics>;
}

const ComponentContext = createContext<ComponentContextValue>({
  definitions: new Map(),
  diagnostics: new Map(),
});

function InfraNode({ id, data, selected }: NodeProps) {
  const { definitions, diagnostics } = useContext(ComponentContext);
  const payload = data as unknown as {
    label: string;
    nodeType: string;
    properties: Record<string, unknown>;
  };
  const definition = definitions.get(payload.nodeType);
  const color = definition?.color ?? categoryColors[definition?.category ?? 'custom'];
  const nodeDiagnostics = diagnostics.get(id);
  const inputs = definition?.inputs ?? [];
  const outputs = definition?.outputs ?? [];

  return (
    <div
      className={cn(
        'infra-node w-[200px] rounded-lg border bg-card/95 shadow-xl backdrop-blur transition-colors',
        selected ? 'border-primary' : 'border-border',
      )}
      style={{ borderTopColor: color, borderTopWidth: 3 }}
      data-testid={`node-${payload.label}`}
    >
      {inputs.length > 0
        ? inputs.map((handle, index) => (
            <Handle
              key={handle.id}
              id={handle.id}
              type="target"
              position={Position.Left}
              style={{ top: `${((index + 1) * 100) / (inputs.length + 1)}%` }}
            />
          ))
        : <Handle type="target" position={Position.Left} id="in" />}

      <div className="flex items-start gap-2.5 p-3">
        <span
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background/80"
          style={{ color }}
        >
          <ComponentIcon name={definition?.icon} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">{payload.label}</p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
            {Math.round(Number(payload.properties.memoryLimitMb ?? 0)) || ''}
            {payload.properties.memoryLimitMb ? ' MB · ' : ''}
            {definition?.title ?? payload.nodeType}
          </p>
          <p className="mt-1 inline-flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
            {payload.nodeType}
          </p>
        </div>
        {nodeDiagnostics ? (
          <div className="flex items-center gap-1" aria-label={`${nodeDiagnostics.errors} errors, ${nodeDiagnostics.warnings} warnings`}>
            {nodeDiagnostics.errors > 0 ? <CircleAlert className="h-3.5 w-3.5 text-danger" /> : null}
            {nodeDiagnostics.warnings > 0 ? <AlertTriangle className="h-3.5 w-3.5 text-warning" /> : null}
          </div>
        ) : null}
      </div>

      {outputs.length > 0
        ? outputs.map((handle, index) => (
            <Handle
              key={handle.id}
              id={handle.id}
              type="source"
              position={Position.Right}
              style={{ top: `${((index + 1) * 100) / (outputs.length + 1)}%` }}
            />
          ))
        : <Handle type="source" position={Position.Right} id="out" />}
    </div>
  );
}

const nodeTypes = { infra: InfraNode };

const edgeColors: Record<string, string> = {
  traffic: '#38bdf8',
  dependency: '#a78bfa',
  volume: '#f59e0b',
  backup: '#34d399',
};

export interface BuilderCanvasProps {
  definitions: Map<string, ComponentDefinition>;
  diagnostics: Map<string, NodeDiagnostics>;
  defaultViewport?: Viewport;
  onViewportChange?: (viewport: Viewport) => void;
}

export function BuilderCanvas(props: BuilderCanvasProps) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function CanvasInner({ definitions, diagnostics, defaultViewport, onViewportChange }: BuilderCanvasProps) {
  const nodes = useBuilderStore((state) => state.nodes);
  const edges = useBuilderStore((state) => state.edges);
  const selectedNodeId = useBuilderStore((state) => state.selectedNodeId);
  const applyNodeChanges = useBuilderStore((state) => state.applyNodeChanges);
  const applyEdgeChanges = useBuilderStore((state) => state.applyEdgeChanges);
  const connect = useBuilderStore((state) => state.connect);
  const selectNode = useBuilderStore((state) => state.selectNode);
  const selectEdge = useBuilderStore((state) => state.selectEdge);
  const addNode = useBuilderStore((state) => state.addNode);
  const pushHistory = useBuilderStore((state) => state.pushHistory);
  const [instance, setInstance] = useState<ReactFlowInstance | null>(null);
  const { theme } = useTheme();

  const rfNodes = useMemo<Node[]>(
    () =>
      nodes.map((node) => ({
        ...node,
        type: 'infra',
        selected: node.id === selectedNodeId,
        data: { label: node.data.label, nodeType: node.type, properties: node.data.properties },
      })) as unknown as Node[],
    [nodes, selectedNodeId],
  );

  const rfEdges = useMemo<Edge[]>(
    () =>
      edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle ?? undefined,
        targetHandle: edge.targetHandle ?? undefined,
        type: 'smoothstep',
        animated: (edge.kind ?? 'traffic') === 'traffic',
        style: {
          stroke: edgeColors[edge.kind ?? 'traffic'],
          opacity: 0.8,
          strokeDasharray: edge.kind === 'dependency' ? '4 3' : undefined,
        },
        markerEnd: { type: 'arrowclosed' as const, color: edgeColors[edge.kind ?? 'traffic'] },
      })),
    [edges],
  );

  const context = useMemo(() => ({ definitions, diagnostics }), [definitions, diagnostics]);

  return (
    <ComponentContext.Provider value={context}>
      <div
        className="relative h-full w-full"
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(event) => {
          event.preventDefault();
          const type = event.dataTransfer.getData('application/infra-component');
          const definition = definitions.get(type);
          if (!definition || !instance) return;
          const position = instance.screenToFlowPosition({ x: event.clientX, y: event.clientY });
          addNode(definition, { x: position.x - 100, y: position.y - 40 });
        }}
        data-testid="canvas"
      >
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          onInit={setInstance}
          onNodesChange={applyNodeChanges}
          onEdgesChange={applyEdgeChanges}
          onConnect={(connection: Connection) => connect(connection)}
          onNodeDragStart={() => pushHistory()}
          onNodeClick={(_event, node) => selectNode(node.id)}
          onEdgeClick={(_event, edge) => selectEdge(edge.id)}
          onPaneClick={() => {
            selectNode(null);
            selectEdge(null);
          }}
          onMoveEnd={(_event, viewport) => onViewportChange?.(viewport)}
          defaultViewport={defaultViewport}
          fitView={!defaultViewport}
          fitViewOptions={{ padding: 0.25, maxZoom: 1.1 }}
          minZoom={0.2}
          maxZoom={2}
          snapToGrid
          snapGrid={[12, 12]}
          deleteKeyCode={['Backspace', 'Delete']}
          proOptions={{ hideAttribution: true }}
          className="bg-background"
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} color={theme === 'dark' ? '#243244' : '#cbd5e1'} />
          <Controls position="bottom-left" showInteractive={false} />
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            className="hidden 2xl:block"
            maskColor={theme === 'dark' ? 'rgba(5,10,18,0.75)' : 'rgba(248,250,252,0.8)'}
            nodeColor={(node) => {
              const definition = definitions.get((node.data as { nodeType?: string }).nodeType ?? '');
              return definition ? categoryColors[definition.category] ?? '#64748b' : '#64748b';
            }}
          />
          <Panel position="top-right" className="!m-3">
            <div className="flex items-center gap-3 rounded-md border border-border bg-card/90 px-2.5 py-1.5 text-[10px] text-muted-foreground shadow backdrop-blur">
              <span data-testid="canvas-node-count">{nodes.length} nodes</span>
              {Object.entries(edgeColors).map(([kind, color]) => (
                <span key={kind} className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3 rounded" style={{ backgroundColor: color }} />
                  {kind}
                </span>
              ))}
            </div>
          </Panel>
          {nodes.length === 0 ? (
            <Panel position="top-center" className="!mt-24">
              <div className="rounded-xl border border-dashed border-border bg-card/80 px-6 py-5 text-center shadow-2xl backdrop-blur">
                <p className="text-sm font-medium">Your canvas is empty</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Drag a service, database or proxy from the left sidebar. Connect components to describe traffic and dependencies.
                </p>
              </div>
            </Panel>
          ) : null}
        </ReactFlow>
      </div>
    </ComponentContext.Provider>
  );
}
