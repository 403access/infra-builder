import type {
  AuditFinding,
  AuditSummary,
  CanvasEdge,
  CanvasNode,
  CompileResult,
  CompiledFile,
  Diagnostic,
  DiscoveredInfrastructure,
  DriftReport,
  PluginListing,
  ProjectSettings,
  SimulationResult,
  SystemFact,
  Viewport,
} from '@infra-builder/core';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  uptimeMs: number;
  database: 'ok' | 'unavailable';
  plugins: number;
  components: number;
}

export interface PluginDto extends PluginListing {
  enabled: boolean;
  source: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  environment: string;
  status: 'draft' | 'active' | 'archived';
  settings: ProjectSettings;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  nodeCount: number;
  edgeCount: number;
  instanceCount: number;
}

export interface GraphDto {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: Viewport;
  version: number;
  updatedAt: string;
}

export interface RevisionDto {
  id: string;
  version: number;
  label: string;
  createdAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  graph: GraphDto;
  revisions: RevisionDto[];
}

export interface CompilationDto {
  id: string;
  projectId: string;
  status: 'success' | 'failed';
  files: CompiledFile[];
  diagnostics: Diagnostic[];
  summary: CompileResult['summary'];
  createdAt: string;
}

export interface SimulateResponse extends SimulationResult {
  durationMs: number;
}

export interface CompileResponse extends CompileResult {
  id: string;
  createdAt: string;
}

export interface InstanceDto {
  id: string;
  projectId: string;
  name: string;
  pluginId: string;
  mode: 'simulated' | 'live';
  host: string | null;
  status: 'online' | 'degraded' | 'offline' | 'unknown';
  health: number;
  detail: Record<string, unknown>;
  createdAt: string;
  lastSeenAt: string;
}

export interface ContainerInfo {
  id: string;
  name: string;
  service: string;
  image: string;
  state: 'running' | 'exited' | 'restarting' | 'paused';
  health: 'healthy' | 'unhealthy' | 'starting' | 'none';
  cpuPercent: number;
  memoryMb: number;
  uptime: string;
  restarts: number;
}

export interface HealthSnapshot {
  instanceId: string;
  status: InstanceDto['status'];
  health: number;
  cpuPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  diskUsedPercent: number;
  containersRunning: number;
  containersTotal: number;
  uptime: string;
  checkedAt: string;
  containers: ContainerInfo[];
}

export interface LogLine {
  id: string;
  timestamp: string;
  service: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
}

export interface ActivityEntry {
  id: string;
  instanceId: string | null;
  projectId: string | null;
  level: 'debug' | 'info' | 'warn' | 'error';
  source: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ActionResponse {
  ok: boolean;
  message: string;
  output?: string;
  instance: InstanceDto;
}

export interface AuditRunDto {
  id: string;
  projectId: string;
  instanceId: string | null;
  status: 'running' | 'completed' | 'failed';
  score: number;
  summary: AuditSummary;
  findings: AuditFinding[];
  facts: SystemFact[];
  createdAt: string;
  completedAt: string | null;
}

export interface BackupRunDto {
  id: string;
  projectId: string;
  nodeId: string;
  provider: string;
  status: 'success' | 'failed' | 'running';
  bytes: number;
  durationMs: number;
  message: string;
  createdAt: string;
}

export interface BackupProviderDto {
  id: string;
  label: string;
  componentType: string;
  description: string;
}

export interface BackupOverview {
  providers: BackupProviderDto[];
  nodes: {
    nodeId: string;
    label: string;
    provider: string;
    schedule: string;
    destination: string;
    lastRun?: BackupRunDto;
  }[];
  runs: BackupRunDto[];
}

export interface DiscoveryRecord extends DriftReport {
  id: string;
  projectId: string;
  instanceId: string | null;
  createdAt: string;
}

export interface DiscoverConnectionInput {
  host: string;
  user?: string;
  port?: number;
  identityFile?: string;
}

export interface DiscoverInput {
  instanceId?: string;
  connection?: DiscoverConnectionInput;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  environment?: 'development' | 'staging' | 'production' | 'test';
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  environment?: string;
  status?: Project['status'];
  settings?: ProjectSettings;
}

export interface SaveGraphInput {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport?: Viewport;
  label?: string;
}

export interface CreateInstanceInput {
  projectId: string;
  name: string;
  mode: 'simulated' | 'live';
  host?: string;
  pluginId?: string;
  connection?: Record<string, unknown>;
}

export interface ActionInput {
  action: 'start' | 'stop' | 'restart' | 'pull' | 'exec';
  service?: string;
  command?: string;
  confirm?: boolean;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Typed HTTP client used by the web app, tests and automation.
 */
export class ApiClient {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'http://localhost:3001').replace(/\/$/, '');
    this.fetchImpl = (options.fetchImpl ?? globalThis.fetch).bind(globalThis);
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}/api${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let body: unknown = undefined;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = text;
    }
    if (!response.ok) {
      const errorBody = body as ApiErrorBody | undefined;
      throw new ApiError(
        response.status,
        errorBody?.error?.code ?? 'api.error',
        errorBody?.error?.message ?? `Request failed with ${response.status}`,
        errorBody?.error?.details,
      );
    }
    return body as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PUT',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'DELETE' });
  }

  streamUrl(path: string): string {
    return `${this.baseUrl}/api${path}`;
  }

  health() {
    return this.get<HealthResponse>('/health');
  }

  plugins() {
    return this.get<{ plugins: PluginDto[] }>('/plugins');
  }

  updatePlugin(id: string, input: { enabled: boolean }) {
    return this.patch<{ id: string; enabled: boolean; requiresRestart: boolean }>(`/plugins/${id}`, input);
  }

  listProjects() {
    return this.get<{ projects: ProjectSummary[] }>('/projects');
  }

  getProject(id: string) {
    return this.get<ProjectDetail>(`/projects/${id}`);
  }

  createProject(input: CreateProjectInput) {
    return this.post<ProjectDetail>('/projects', input);
  }

  updateProject(id: string, input: UpdateProjectInput) {
    return this.patch<ProjectDetail>(`/projects/${id}`, input);
  }

  deleteProject(id: string) {
    return this.delete<{ deleted: boolean }>(`/projects/${id}`);
  }

  saveGraph(id: string, input: SaveGraphInput) {
    return this.put<{ graph: GraphDto }>(`/projects/${id}/graph`, input);
  }

  simulate(id: string) {
    return this.post<SimulateResponse>(`/projects/${id}/simulate`);
  }

  compile(id: string) {
    return this.post<CompileResponse>(`/projects/${id}/compile`);
  }

  listCompilations(id: string) {
    return this.get<{ compilations: CompilationDto[] }>(`/projects/${id}/compilations`);
  }

  getCompilation(id: string) {
    return this.get<CompilationDto>(`/compilations/${id}`);
  }

  listInstances(projectId?: string) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return this.get<{ instances: InstanceDto[] }>(`/instances${query}`);
  }

  getInstance(id: string) {
    return this.get<InstanceDto & { healthSnapshot: HealthSnapshot; containers: ContainerInfo[] }>(`/instances/${id}`);
  }

  createInstance(input: CreateInstanceInput) {
    return this.post<InstanceDto>('/instances', input);
  }

  deleteInstance(id: string) {
    return this.delete<{ deleted: boolean }>(`/instances/${id}`);
  }

  instanceHealth(id: string) {
    return this.get<HealthSnapshot>(`/instances/${id}/health`);
  }

  instanceContainers(id: string) {
    return this.get<{ containers: ContainerInfo[] }>(`/instances/${id}/containers`);
  }

  runAction(id: string, input: ActionInput) {
    return this.post<ActionResponse>(`/instances/${id}/actions`, input);
  }

  systemInfo(id: string) {
    return this.get<{ facts: SystemFact[]; collectedAt: string }>(`/instances/${id}/system-info`);
  }

  discover(projectId: string, input: DiscoverInput) {
    return this.post<DiscoveryRecord>(`/projects/${projectId}/discover`, input);
  }

  discoveries(projectId: string, instanceId?: string) {
    const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
    return this.get<{ discoveries: DiscoveryRecord[] }>(`/projects/${projectId}/discoveries${query}`);
  }

  getDiscovery(id: string) {
    return this.get<DiscoveryRecord>(`/discoveries/${id}`);
  }

  activity(instanceId?: string) {
    const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
    return this.get<{ activity: ActivityEntry[] }>(`/activity${query}`);
  }

  listAudits(projectId: string) {
    return this.get<{ audits: AuditRunDto[] }>(`/projects/${projectId}/audits`);
  }

  getAudit(runId: string) {
    return this.get<AuditRunDto>(`/audits/${runId}`);
  }

  runAudit(projectId: string, instanceId?: string) {
    return this.post<AuditRunDto>(`/projects/${projectId}/audits`, instanceId ? { instanceId } : {});
  }

  auditRules() {
    return this.get<{ rules: unknown[] }>('/audit-rules');
  }

  backups(projectId: string) {
    return this.get<BackupOverview>(`/projects/${projectId}/backups`);
  }

  runBackup(projectId: string, nodeId: string) {
    return this.post<{ run: BackupRunDto; overview: BackupOverview }>(
      `/projects/${projectId}/backups/${nodeId}/run`,
    );
  }

  backupRuns(projectId: string) {
    return this.get<{ runs: BackupRunDto[] }>(`/projects/${projectId}/backup-runs`);
  }
}

export type {
  ProjectSettings,
  SimulationResult,
  CompileResult,
  CompiledFile,
  Diagnostic,
  SystemFact,
  AuditFinding,
  DiscoveredInfrastructure,
  DriftReport,
};
