import type {
  CanvasEdge,
  CanvasNode,
  ComponentDefinition,
  InfraGraph,
  InfraPlugin,
  JsonValue,
  ResolvedNode,
} from './types';

export interface ComponentRef {
  definition: ComponentDefinition;
  pluginId: string;
}

export interface ResolveResult {
  nodes: ResolvedNode[];
  components: Map<string, ComponentRef>;
}

export function emptyGraph(): InfraGraph {
  return { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } };
}

export function buildComponentIndex(plugins: InfraPlugin[]): Map<string, ComponentRef> {
  const index = new Map<string, ComponentRef>();
  for (const plugin of plugins) {
    for (const definition of plugin.components ?? []) {
      if (!index.has(definition.type)) {
        index.set(definition.type, { definition, pluginId: plugin.manifest.id });
      }
    }
  }
  return index;
}

export function defaultProperties(definition: ComponentDefinition): Record<string, JsonValue> {
  const properties: Record<string, JsonValue> = {};
  for (const property of definition.properties) {
    properties[property.key] = property.default ?? (property.type === 'boolean' ? false : '');
  }
  return properties;
}

export function resolveNodes(
  graph: InfraGraph,
  components: Map<string, ComponentRef>,
): ResolvedNode[] {
  const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]));
  return graph.nodes.flatMap((node) => {
    const ref = components.get(node.type);
    if (!ref) return [];
    const inbound = graph.edges.filter((edge) => edge.target === node.id);
    const outbound = graph.edges.filter((edge) => edge.source === node.id);
    return [
      {
        ...node,
        definition: ref.definition,
        pluginId: ref.pluginId,
        properties: { ...defaultProperties(ref.definition), ...node.data.properties },
        inbound,
        outbound,
      },
    ];
  });
}

export function createNode(
  definition: ComponentDefinition,
  position: { x: number; y: number },
  input: { id?: string; label?: string; properties?: Record<string, JsonValue> } = {},
): CanvasNode {
  return {
    id: input.id ?? `node_${crypto.randomUUID().slice(0, 8)}`,
    type: definition.type,
    position,
    data: {
      label: input.label ?? definition.title,
      properties: { ...defaultProperties(definition), ...(input.properties ?? {}) },
    },
  };
}

export function updateNodeProperties(
  node: CanvasNode,
  patch: Record<string, JsonValue>,
): CanvasNode {
  return {
    ...node,
    data: {
      ...node.data,
      properties: { ...node.data.properties, ...patch },
    },
  };
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63) || 'item';
}

export function sanitizeRelativePath(path: string): string | null {
  const normalized = path.replace(/\\/g, '/').replace(/^\.\//, '');
  if (normalized.startsWith('/') || normalized.includes('\0')) return null;
  if (normalized.split('/').some((segment) => segment === '..')) return null;
  return normalized || null;
}

export function dedupeDiagnostics<T extends { code: string; message: string; nodeId?: string }>(
  diagnostics: T[],
): T[] {
  const seen = new Set<string>();
  return diagnostics.filter((diagnostic) => {
    const key = `${diagnostic.code}|${diagnostic.nodeId ?? ''}|${diagnostic.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function parseStringList(value: JsonValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value !== 'string') return [];
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseKeyValueLines(value: JsonValue | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value)) {
      result[key] = String(item);
    }
    return result;
  }
  for (const line of parseStringList(value)) {
    const separator = line.indexOf('=');
    if (separator > 0) {
      result[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
    }
  }
  return result;
}

export function graphStats(graph: InfraGraph) {
  const categories = new Map<string, number>();
  for (const node of graph.nodes) {
    const prefix = node.type.split('.')[0] ?? 'other';
    categories.set(prefix, (categories.get(prefix) ?? 0) + 1);
  }
  return {
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    categories: Object.fromEntries(categories),
  };
}

export function edgeKind(edge: CanvasEdge): NonNullable<CanvasEdge['kind']> {
  return edge.kind ?? 'traffic';
}

export function nodeLabel(node: CanvasNode | ResolvedNode): string {
  return node.data.label || node.type;
}
