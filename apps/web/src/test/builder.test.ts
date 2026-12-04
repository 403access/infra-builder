import { beforeEach, describe, expect, test } from 'vitest';
import { useBuilderStore } from '../stores/builder';
import type { ComponentDefinition } from '@infra-builder/core';

const service: ComponentDefinition = {
  type: 'test.service',
  title: 'Test Service',
  category: 'app',
  description: 'A test service',
  icon: 'Box',
  properties: [
    { key: 'image', label: 'Image', type: 'text', default: 'nginx:1.27' },
    { key: 'port', label: 'Port', type: 'port', default: 80 },
  ],
};

const database: ComponentDefinition = {
  type: 'test.database',
  title: 'Test DB',
  category: 'database',
  description: 'A test database',
  icon: 'Database',
  properties: [{ key: 'port', label: 'Port', type: 'port', default: 5432 }],
};

describe('builder store', () => {
  beforeEach(() => useBuilderStore.getState().reset());

  test('loads a graph and resets history', () => {
    useBuilderStore.getState().load('p1', {
      nodes: [{ id: 'n1', type: 'test.service', position: { x: 1, y: 2 }, data: { label: 'one', properties: {} } }],
      edges: [],
    });
    const state = useBuilderStore.getState();
    expect(state.loaded).toBe(true);
    expect(state.dirty).toBe(false);
    expect(state.nodes).toHaveLength(1);
    expect(state.past).toHaveLength(0);
  });

  test('adds nodes, marks dirty and supports undo/redo', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    const id = useBuilderStore.getState().addNode(service, { x: 10, y: 20 });
    expect(useBuilderStore.getState().nodes).toHaveLength(1);
    expect(useBuilderStore.getState().dirty).toBe(true);
    expect(useBuilderStore.getState().selectedNodeId).toBe(id);

    useBuilderStore.getState().undo();
    expect(useBuilderStore.getState().nodes).toHaveLength(0);
    useBuilderStore.getState().redo();
    expect(useBuilderStore.getState().nodes).toHaveLength(1);
  });

  test('creates unique labels', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    useBuilderStore.getState().addNode(service, { x: 0, y: 0 });
    useBuilderStore.getState().addNode(service, { x: 10, y: 0 });
    expect(useBuilderStore.getState().nodes.map((node) => node.data.label)).toEqual(['Test Service', 'Test Service 2']);
  });

  test('updates properties immutably', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    const id = useBuilderStore.getState().addNode(service, { x: 0, y: 0 });
    useBuilderStore.getState().updateProperties(id, { image: 'nginx:1.28', port: 8080 });
    const node = useBuilderStore.getState().nodes[0];
    expect(node?.data.properties.image).toBe('nginx:1.28');
    expect(node?.data.properties.port).toBe(8080);
    expect(useBuilderStore.getState().past.length).toBeGreaterThanOrEqual(2);
  });

  test('infers dependency edges for databases and removes attached edges', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    const app = useBuilderStore.getState().addNode(service, { x: 0, y: 0 });
    const db = useBuilderStore.getState().addNode(database, { x: 200, y: 0 });
    useBuilderStore.getState().connect({ source: app, target: db, sourceHandle: 'out', targetHandle: 'in' });
    const edge = useBuilderStore.getState().edges[0];
    expect(edge?.kind).toBe('dependency');

    useBuilderStore.getState().removeNode(db);
    expect(useBuilderStore.getState().nodes).toHaveLength(1);
    expect(useBuilderStore.getState().edges).toHaveLength(0);
  });

  test('markSaved clears dirty', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    useBuilderStore.getState().addNode(service, { x: 0, y: 0 });
    expect(useBuilderStore.getState().dirty).toBe(true);
    useBuilderStore.getState().markSaved();
    expect(useBuilderStore.getState().dirty).toBe(false);
  });
});
