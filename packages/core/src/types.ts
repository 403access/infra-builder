/**
 * Core domain types shared by the API, the web client and every plugin.
 * This module intentionally has zero runtime dependencies.
 */

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export const COMPONENT_CATEGORIES = [
  'app',
  'proxy',
  'database',
  'network',
  'storage',
  'logging',
  'monitoring',
  'backup',
  'security',
  'custom',
] as const;

export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  app: 'Applications',
  proxy: 'Proxies & Edge',
  database: 'Databases',
  network: 'Networking',
  storage: 'Storage',
  logging: 'Logging',
  monitoring: 'Monitoring',
  backup: 'Backup & Recovery',
  security: 'Security',
  custom: 'Custom',
};

export type PropertyType =
  | 'text'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'textarea'
  | 'secret'
  | 'port'
  | 'path'
  | 'duration'
  | 'keyvalue';

export interface PropertyOption {
  label: string;
  value: string;
}

export interface PropertyDefinition {
  key: string;
  label: string;
  type: PropertyType;
  default?: JsonValue;
  options?: PropertyOption[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  min?: number;
  max?: number;
  step?: number;
  group?: string;
  advanced?: boolean;
}

export interface PortDefinition {
  id: string;
  label: string;
  kind?: 'traffic' | 'dependency' | 'volume' | 'backup';
  multiple?: boolean;
}

export interface ComponentDefinition {
  /** Globally unique component type, e.g. `docker.service`. */
  type: string;
  title: string;
  category: ComponentCategory;
  description: string;
  /** Lucide icon name rendered by the web client. */
  icon: string;
  color?: string;
  tags?: string[];
  inputs?: PortDefinition[];
  outputs?: PortDefinition[];
  properties: PropertyDefinition[];
  singleton?: boolean;
  /** Documentation slug rendered in the inspector. */
  docs?: string;
}

export interface CanvasNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: {
    label: string;
    properties: Record<string, JsonValue>;
    notes?: string;
    locked?: boolean;
  };
}

export type EdgeKind = 'traffic' | 'dependency' | 'volume' | 'backup';

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  kind?: EdgeKind;
  label?: string;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface InfraGraph {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport?: Viewport;
}

export interface ProjectSettings {
  composeVersion?: string;
  environment?: string;
  timezone?: string;
  domain?: string;
  [key: string]: JsonValue | undefined;
}

export interface ProjectSnapshot {
  id: string;
  name: string;
  description?: string;
  environment: string;
  settings: ProjectSettings;
}

export interface ResolvedNode extends CanvasNode {
  definition: ComponentDefinition;
  pluginId: string;
  properties: Record<string, JsonValue>;
  inbound: CanvasEdge[];
  outbound: CanvasEdge[];
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  nodeId?: string;
  pluginId?: string;
  remediation?: string;
}

export interface CompiledFile {
  path: string;
  content: string;
  language: 'yaml' | 'json' | 'shell' | 'text' | 'nginx' | 'env' | 'toml' | 'ini';
  executable?: boolean;
}

export interface PortBinding {
  nodeId: string;
  port: number;
  protocol: 'tcp' | 'udp';
  hostPort?: number;
  label?: string;
}

export interface ResourceEstimate {
  memoryMb?: number;
  cpu?: number;
  storageGb?: number;
}

export interface EndpointInfo {
  nodeId: string;
  url: string;
  label: string;
  internal?: boolean;
}

export interface SimulationStep {
  id: string;
  label: string;
  status: 'passed' | 'warning' | 'failed';
  detail: string;
  durationMs?: number;
}

export interface SimulationResult {
  ok: boolean;
  diagnostics: Diagnostic[];
  ports: PortBinding[];
  endpoints: EndpointInfo[];
  resources: Required<ResourceEstimate>;
  timeline: SimulationStep[];
  summary: {
    nodes: number;
    edges: number;
    services: number;
    backups: number;
    errors: number;
    warnings: number;
    readiness: number;
    estimatedMonthlyCostUsd: number;
  };
}

export interface CompileSummary {
  files: number;
  services: number;
  errors: number;
  warnings: number;
  plugins: string[];
}

export interface CompileResult {
  ok: boolean;
  files: CompiledFile[];
  diagnostics: Diagnostic[];
  summary: CompileSummary;
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  homepage?: string;
  license?: string;
  capabilities: PluginCapability[];
  categories: ComponentCategory[];
}

export type PluginCapability =
  | 'components'
  | 'compiler'
  | 'simulator'
  | 'audit'
  | 'collector'
  | 'actions'
  | 'backup';

export interface CompileContext {
  project: ProjectSnapshot;
  graph: InfraGraph;
  nodes: ResolvedNode[];
  outputDir: string;
}

export interface CompileOutput {
  files?: CompiledFile[];
  diagnostics?: Diagnostic[];
}

export interface SimulationContext {
  project: ProjectSnapshot;
  graph: InfraGraph;
  nodes: ResolvedNode[];
}

export interface SimulationContribution {
  diagnostics?: Diagnostic[];
  ports?: PortBinding[];
  endpoints?: EndpointInfo[];
  resources?: ResourceEstimate;
  steps?: SimulationStep[];
}

export type AuditSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AuditCategory =
  | 'security'
  | 'reliability'
  | 'backup'
  | 'performance'
  | 'compliance'
  | 'operations';

export interface SystemFact {
  id: string;
  source: string;
  collector: string;
  key: string;
  label: string;
  value: JsonValue;
  status?: 'ok' | 'warning' | 'critical' | 'info';
  detail?: string;
  path?: string;
}

export interface AuditFinding {
  ruleId: string;
  title: string;
  detail: string;
  severity: AuditSeverity;
  category: AuditCategory;
  remediation?: string;
  nodeId?: string;
  resource?: string;
  evidence?: JsonValue;
}

export interface AuditContext {
  project: ProjectSnapshot;
  graph: InfraGraph;
  nodes: ResolvedNode[];
  facts: SystemFact[];
}

export interface AuditRule {
  id: string;
  title: string;
  description: string;
  severity: AuditSeverity;
  category: AuditCategory;
  componentTypes?: string[];
  evaluate(ctx: AuditContext): AuditFinding[] | void;
}

export interface AuditSummary {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  total: number;
}

export interface AuditReport {
  score: number;
  findings: AuditFinding[];
  summary: AuditSummary;
  evaluatedRules: number;
  passedRules: number;
}

export interface InstanceTarget {
  id: string;
  name?: string;
  host?: string;
  mode: 'simulated' | 'live';
  pluginId: string;
  connection?: Record<string, JsonValue>;
}

export interface CollectContext {
  target?: InstanceTarget;
  project?: ProjectSnapshot;
  /** Read-only command executor supplied by the API for live targets. */
  run?: (args: string[], timeoutMs?: number) => Promise<{
    code: number;
    stdout: string;
    stderr: string;
  }>;
}

export interface Collector {
  id: string;
  label: string;
  description?: string;
  collect(ctx: CollectContext): Promise<SystemFact[]>;
}

export interface ActionContext {
  instance: InstanceTarget;
  args?: Record<string, JsonValue>;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  output?: string;
  data?: JsonValue;
}

export interface PluginAction {
  id: string;
  label: string;
  description?: string;
  dangerous?: boolean;
  run(ctx: ActionContext): Promise<ActionResult>;
}

export interface InfraPlugin {
  manifest: PluginManifest;
  components?: ComponentDefinition[];
  compile?(ctx: CompileContext): CompileOutput | Promise<CompileOutput>;
  simulate?(ctx: SimulationContext): SimulationContribution | Promise<SimulationContribution>;
  auditRules?: AuditRule[];
  collectors?: Collector[];
  actions?: PluginAction[];
}

export interface PluginListing {
  manifest: PluginManifest;
  components: ComponentDefinition[];
  auditRuleCount: number;
  actionCount: number;
}

export interface AuditRunRecord {
  id: string;
  projectId: string;
  instanceId?: string | null;
  status: 'running' | 'completed' | 'failed';
  score: number;
  summary: AuditSummary;
  findings: AuditFinding[];
  createdAt: string;
}
