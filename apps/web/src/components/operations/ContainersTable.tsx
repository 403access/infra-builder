import { Play, RotateCw, Square, Terminal } from 'lucide-react';
import type { ContainerInfo } from '@infra-builder/api-client';
import { Badge, Button, StatusDot } from '@infra-builder/ui';
import { formatBytes } from '../../lib/format';

export function ContainersTable({
  containers,
  busy,
  onRestart,
  onStop,
  onExec,
}: {
  containers: ContainerInfo[];
  busy: boolean;
  onRestart: (service: string) => void;
  onStop: (service: string) => void;
  onExec: (service: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[820px] text-left text-xs">
        <thead className="bg-card/70 text-[10px] uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Container</th>
            <th className="px-3 py-2 font-medium">Image</th>
            <th className="px-3 py-2 font-medium">State</th>
            <th className="px-3 py-2 font-medium">CPU</th>
            <th className="px-3 py-2 font-medium">Memory</th>
            <th className="px-3 py-2 font-medium">Uptime</th>
            <th className="px-3 py-2 font-medium">Restarts</th>
            <th className="px-3 py-2 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {containers.map((container) => (
            <tr key={container.id} className="hover:bg-accent/30" data-testid={`container-${container.service}`}>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <StatusDot status={container.health === 'unhealthy' ? 'degraded' : container.state === 'running' ? 'online' : 'offline'} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{container.service}</p>
                    <p className="truncate font-mono text-[10px] text-muted-foreground">{container.name}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2 font-mono text-[10px] text-muted-foreground">{container.image}</td>
              <td className="px-3 py-2">
                <Badge variant={container.state === 'running' ? 'success' : 'warning'}>{container.state}</Badge>
              </td>
              <td className="px-3 py-2">{container.cpuPercent.toFixed(1)}%</td>
              <td className="px-3 py-2">{formatBytes(container.memoryMb * 1024 * 1024)}</td>
              <td className="px-3 py-2 text-muted-foreground">{container.uptime}</td>
              <td className="px-3 py-2">{container.restarts}</td>
              <td className="px-3 py-2">
                <div className="flex justify-end gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={`Restart ${container.service}`}
                    aria-label={`Restart ${container.service}`}
                    disabled={busy}
                    onClick={() => onRestart(container.service)}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={`Stop ${container.service}`}
                    aria-label={`Stop ${container.service}`}
                    disabled={busy}
                    onClick={() => onStop(container.service)}
                  >
                    <Square className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={`Execute command in ${container.service}`}
                    aria-label={`Execute command in ${container.service}`}
                    disabled={busy}
                    onClick={() => onExec(container.service)}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                  </Button>
                  {container.state !== 'running' ? (
                    <Button size="icon-sm" variant="ghost" title={`Start ${container.service}`} aria-label={`Start ${container.service}`} disabled={busy}>
                      <Play className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
          {containers.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">
                No containers reported. The host may be offline or Docker may be unavailable.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
