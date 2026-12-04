import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Blocks, Puzzle } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Skeleton, Switch } from '@infra-builder/ui';
import { api } from '../lib/api';
import { queryKeys, usePlugins } from '../lib/queries';
import { PageHeader } from '../components/PageHeader';
import { toast } from '../stores/toast';

export function PluginsPage() {
  const plugins = usePlugins();
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.updatePlugin(id, { enabled }),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.plugins });
      toast({
        title: `${variables.enabled ? 'Enabled' : 'Disabled'} plugin`,
        description: 'Restart the API to rebuild the active plugin registry.',
        variant: 'success',
      });
    },
    onError: (error) => toast({ title: 'Could not update plugin', description: String(error), variant: 'error' }),
  });

  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Plugins"
        description="Every capability is contributed by a plugin: components, compilers, simulators, collectors, actions and audit rules."
      />
      <div className="mx-auto w-full max-w-5xl space-y-4 px-6 py-6">
        {plugins.isLoading ? (
          <>
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </>
        ) : plugins.isError ? (
          <EmptyState title="Could not load plugins" description="Check that the API is running." />
        ) : plugins.data?.length ? (
          plugins.data.map((plugin) => (
            <Card key={plugin.manifest.id}>
              <CardHeader className="flex-row items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="rounded-lg border border-border bg-background p-2.5 text-primary">
                    <Puzzle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>{plugin.manifest.name}</CardTitle>
                      <Badge variant="outline">v{plugin.manifest.version}</Badge>
                      <Badge variant={plugin.enabled ? 'success' : 'secondary'}>
                        {plugin.enabled ? 'enabled' : 'disabled'}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">{plugin.manifest.description}</CardDescription>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {plugin.manifest.capabilities.map((capability) => (
                        <Badge key={capability} variant="info">
                          {capability}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                <Switch
                  checked={plugin.enabled}
                  onCheckedChange={(enabled) => toggle.mutate({ id: plugin.manifest.id, enabled })}
                  label={`Toggle ${plugin.manifest.name}`}
                />
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Components ({plugin.components.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {plugin.components.map((component) => (
                      <Badge key={component.type} variant="secondary">
                        {component.title}
                        <span className="ml-1 font-mono text-[9px] text-muted-foreground">{component.type}</span>
                      </Badge>
                    ))}
                    {plugin.components.length === 0 ? (
                      <span className="text-xs text-muted-foreground">No components — this plugin contributes audit rules or collectors.</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-[11px] text-muted-foreground">
                  <span>{plugin.auditRuleCount} audit rules</span>
                  <span>{plugin.actionCount} actions</span>
                  <span>author: {plugin.manifest.author}</span>
                  <span>source: {plugin.source}</span>
                  {plugin.manifest.license ? <span>{plugin.manifest.license}</span> : null}
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <EmptyState icon={<Blocks className="h-8 w-8" />} title="No plugins installed" />
        )}
      </div>
    </div>
  );
}
