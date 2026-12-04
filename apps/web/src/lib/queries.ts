import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateProjectInput, SaveGraphInput, UpdateProjectInput } from '@infra-builder/api-client';
import { api } from './api';

export const queryKeys = {
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  plugins: ['plugins'] as const,
  compilations: (id: string) => ['projects', id, 'compilations'] as const,
  instances: (projectId?: string) => ['instances', projectId ?? 'all'] as const,
  instance: (id: string) => ['instances', id] as const,
  activity: (instanceId?: string) => ['activity', instanceId ?? 'all'] as const,
  audits: (projectId: string) => ['audits', projectId] as const,
  audit: (runId: string) => ['audit', runId] as const,
  backups: (projectId: string) => ['backups', projectId] as const,
  systemInfo: (id: string) => ['instances', id, 'system-info'] as const,
  discoveries: (projectId: string, instanceId?: string) =>
    ['discoveries', projectId, instanceId ?? 'all'] as const,
};

export function useProjects() {
  return useQuery({
    queryKey: queryKeys.projects,
    queryFn: async () => (await api.listProjects()).projects,
  });
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.project(id ?? ''),
    queryFn: () => api.getProject(id!),
    enabled: Boolean(id),
  });
}

export function usePlugins() {
  return useQuery({
    queryKey: queryKeys.plugins,
    queryFn: async () => (await api.plugins()).plugins,
    staleTime: 30_000,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => api.createProject(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProjectInput }) => api.updateProject(id, input),
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects });
      queryClient.invalidateQueries({ queryKey: queryKeys.project(project.id) });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
  });
}

export function useSaveGraph(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveGraphInput) => api.saveGraph(projectId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects });
      queryClient.invalidateQueries({ queryKey: queryKeys.project(projectId) });
    },
  });
}

export function useSimulate(projectId: string) {
  return useMutation({ mutationFn: () => api.simulate(projectId) });
}

export function useCompile(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.compile(projectId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.compilations(projectId) }),
  });
}

export function useCompilations(projectId: string) {
  return useQuery({
    queryKey: queryKeys.compilations(projectId),
    queryFn: async () => (await api.listCompilations(projectId)).compilations,
  });
}

export function useInstances(projectId?: string) {
  return useQuery({
    queryKey: queryKeys.instances(projectId),
    queryFn: async () => (await api.listInstances(projectId)).instances,
  });
}

export function useInstance(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.instance(id ?? ''),
    queryFn: () => api.getInstance(id!),
    enabled: Boolean(id),
  });
}

export function useCreateInstance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.createInstance>[0]) => api.createInstance(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['instances'] }),
  });
}

export function useDeleteInstance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteInstance(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['instances'] }),
  });
}

export function useInstanceAction(instanceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.runAction>[1]) => api.runAction(instanceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.instance(instanceId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.activity(instanceId) });
      queryClient.invalidateQueries({ queryKey: ['instances'] });
    },
  });
}

export function useActivity(instanceId?: string) {
  return useQuery({
    queryKey: queryKeys.activity(instanceId),
    queryFn: async () => (await api.activity(instanceId)).activity,
  });
}

export function useSystemInfo(instanceId: string) {
  return useQuery({
    queryKey: queryKeys.systemInfo(instanceId),
    queryFn: () => api.systemInfo(instanceId),
    retry: 0,
  });
}

export function useAudits(projectId: string) {
  return useQuery({
    queryKey: queryKeys.audits(projectId),
    queryFn: async () => (await api.listAudits(projectId)).audits,
    enabled: Boolean(projectId),
  });
}

export function useAudit(runId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.audit(runId ?? ''),
    queryFn: () => api.getAudit(runId!),
    enabled: Boolean(runId),
  });
}

export function useRunAudit(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (instanceId?: string) => api.runAudit(projectId, instanceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.audits(projectId) });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

export function useBackups(projectId: string) {
  return useQuery({
    queryKey: queryKeys.backups(projectId),
    queryFn: () => api.backups(projectId),
    enabled: Boolean(projectId),
  });
}

export function useRunBackup(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nodeId: string) => api.runBackup(projectId, nodeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.backups(projectId) });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

export function useDiscoveries(projectId: string, instanceId?: string) {
  return useQuery({
    queryKey: queryKeys.discoveries(projectId, instanceId),
    queryFn: async () => (await api.discoveries(projectId, instanceId)).discoveries,
    enabled: Boolean(projectId),
  });
}

export function useRunDiscovery(projectId: string, instanceId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.discover>[1]) => api.discover(projectId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.discoveries(projectId, instanceId) });
      queryClient.invalidateQueries({ queryKey: ['discoveries'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}
