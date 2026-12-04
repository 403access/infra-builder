import { create } from 'zustand';
import {
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from '@xyflow/react';
import {
  createNode,
  defaultProperties,
  type CanvasEdge,
  type CanvasNode,
  type ComponentDefinition,
  type EdgeKind,
  type InfraGraph,
  type JsonValue,
} from '@infra-builder/core';

interface Snapshot {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface BuilderState {
  projectId: string | null;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  dirty: boolean;
  loaded: boolean;
  past: Snapshot[];
  future: Snapshot[];
  load: (projectId: string, graph: InfraGraph) => void;
  addNode: (definition: ComponentDefinition, position: { x: number; y: number }) => string;
  connect: (connection: Connection) => void;
  applyNodeChanges: (changes: NodeChange[]) => void;
  applyEdgeChanges: (changes: EdgeChange[]) => void;
  selectNode: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  updateProperties: (id: string, patch: Record<string, JsonValue>) => void;
  updateNodeData: (id: string, patch: { label?: string; notes?: string }) => void;
  removeNode: (id: string) => void;
  removeEdge: (id: string) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  markSaved: () => void;
  markDirty: () => void;
  reset: () => void;
}

const HISTORY_LIMIT = 50;

function snapshot(state: BuilderState): Snapshot {
  return { nodes: state.nodes, edges: state.edges };
}

function withHistory(state: BuilderState): Partial<BuilderState> {
  return {
    past: [...state.past, snapshot(state)].slice(-HISTORY_LIMIT),
    future: [],
    dirty: true,
  };
}

function uniqueLabel(nodes: CanvasNode[], base: string): string {
  const existing = new Set(nodes.map((node) => node.data.label.toLowerCase()));
  if (!existing.has(base.toLowerCase())) return base;
  let index = 2;
  while (existing.has(`${base} ${index}`.toLowerCase())) index += 1;
  return `${base} ${index}`;
}

function inferEdgeKind(source: CanvasNode | undefined, target: CanvasNode | undefined): EdgeKind {
  if (source?.type.includes('backup') || target?.type.includes('backup')) return 'backup';
  if (source?.type.includes('network')) return 'traffic';
  if (target?.type.includes('volume') || source?.type.includes('volume')) return 'volume';
  if (target?.type.includes('database') || target?.type.includes('logging')) return 'dependency';
  return 'traffic';
}

export const useBuilderStore = create<BuilderState>((set, get) => ({
  projectId: null,
  nodes: [],
  edges: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  dirty: false,
  loaded: false,
  past: [],
  future: [],

  load: (projectId, graph) =>
    set({
      projectId,
      nodes: graph.nodes ?? [],
      edges: graph.edges ?? [],
      selectedNodeId: null,
      selectedEdgeId: null,
      dirty: false,
      loaded: true,
      past: [],
      future: [],
    }),

  addNode: (definition, position) => {
    const state = get();
    const base = createNode(definition, position, {
      label: uniqueLabel(state.nodes, definition.title),
      properties: defaultProperties(definition),
    });
    set({
      ...withHistory(state),
      nodes: [...state.nodes, base],
      selectedNodeId: base.id,
      selectedEdgeId: null,
    });
    return base.id;
  },

  connect: (connection) => {
    const state = get();
    if (!connection.source || !connection.target) return;
    if (state.edges.some((edge) => edge.source === connection.source && edge.target === connection.target)) {
      return;
    }
    const edge: CanvasEdge = {
      id: `edge_${crypto.randomUUID().slice(0, 8)}`,
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? undefined,
      targetHandle: connection.targetHandle ?? undefined,
      kind: inferEdgeKind(
        state.nodes.find((node) => node.id === connection.source),
        state.nodes.find((node) => node.id === connection.target),
      ),
    };
    set({ ...withHistory(state), edges: [...state.edges, edge] });
  },

  applyNodeChanges: (changes) => {
    const state = get();
    const next = applyNodeChanges(changes, state.nodes as never[]) as unknown as CanvasNode[];
    const removed = changes.some((change) => change.type === 'remove');
    const selected = changes.find((change) => change.type === 'select' && change.selected);
    set({
      nodes: next,
      edges: removed
        ? state.edges.filter((edge) => next.some((node) => node.id === edge.source) && next.some((node) => node.id === edge.target))
        : state.edges,
      selectedNodeId: selected && 'id' in selected ? selected.id : state.selectedNodeId,
      ...(removed ? { dirty: true } : {}),
    });
  },

  applyEdgeChanges: (changes) => {
    const state = get();
    const next = applyEdgeChanges(changes, state.edges as never[]) as unknown as CanvasEdge[];
    const removed = changes.some((change) => change.type === 'remove');
    set({ edges: next, ...(removed ? { dirty: true } : {}) });
  },

  selectNode: (id) => set({ selectedNodeId: id, selectedEdgeId: null }),
  selectEdge: (id) => set({ selectedEdgeId: id, selectedNodeId: null }),

  updateProperties: (id, patch) => {
    const state = get();
    set({
      ...withHistory(state),
      nodes: state.nodes.map((node) =>
        node.id === id
          ? { ...node, data: { ...node.data, properties: { ...node.data.properties, ...patch } } }
          : node,
      ),
    });
  },

  updateNodeData: (id, patch) => {
    const state = get();
    set({
      ...withHistory(state),
      nodes: state.nodes.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...patch } } : node,
      ),
    });
  },

  removeNode: (id) => {
    const state = get();
    set({
      ...withHistory(state),
      nodes: state.nodes.filter((node) => node.id !== id),
      edges: state.edges.filter((edge) => edge.source !== id && edge.target !== id),
      selectedNodeId: state.selectedNodeId === id ? null : state.selectedNodeId,
    });
  },

  removeEdge: (id) => {
    const state = get();
    set({
      ...withHistory(state),
      edges: state.edges.filter((edge) => edge.id !== id),
      selectedEdgeId: state.selectedEdgeId === id ? null : state.selectedEdgeId,
    });
  },

  pushHistory: () => {
    const state = get();
    set({ past: [...state.past, snapshot(state)].slice(-HISTORY_LIMIT), future: [] });
  },

  undo: () => {
    const state = get();
    const previous = state.past[state.past.length - 1];
    if (!previous) return;
    set({
      nodes: previous.nodes,
      edges: previous.edges,
      past: state.past.slice(0, -1),
      future: [snapshot(state), ...state.future].slice(0, HISTORY_LIMIT),
      selectedNodeId: null,
      selectedEdgeId: null,
      dirty: true,
    });
  },

  redo: () => {
    const state = get();
    const next = state.future[0];
    if (!next) return;
    set({
      nodes: next.nodes,
      edges: next.edges,
      past: [...state.past, snapshot(state)].slice(-HISTORY_LIMIT),
      future: state.future.slice(1),
      selectedNodeId: null,
      selectedEdgeId: null,
      dirty: true,
    });
  },

  markSaved: () => set({ dirty: false }),
  markDirty: () => set({ dirty: true }),
  reset: () =>
    set({
      projectId: null,
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedEdgeId: null,
      dirty: false,
      loaded: false,
      past: [],
      future: [],
    }),
}));
