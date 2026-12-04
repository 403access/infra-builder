import { useEffect, useState } from 'react';
import { AlertTriangle, Radar } from 'lucide-react';
import type { DiscoveryRecord } from '@infra-builder/api-client';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@infra-builder/ui';
import { useRunDiscovery } from '../../lib/queries';
import { DriftReportView } from './DriftReportView';
import { toast } from '../../stores/toast';

export function DiscoveryDialog({
  projectId,
  projectName,
  defaultHost,
  open,
  onOpenChange,
}: {
  projectId: string;
  projectName: string;
  defaultHost?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const run = useRunDiscovery(projectId);
  const [host, setHost] = useState(defaultHost ?? '');
  const [user, setUser] = useState('root');
  const [port, setPort] = useState('');
  const [identityFile, setIdentityFile] = useState('');
  const [report, setReport] = useState<DiscoveryRecord | null>(null);

  useEffect(() => {
    if (open && !host && defaultHost) setHost(defaultHost);
  }, [open, host, defaultHost]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const result = await run.mutateAsync({
        connection: {
          host: host.trim(),
          user: user.trim() || 'root',
          ...(port ? { port: Number(port) } : {}),
          ...(identityFile.trim() ? { identityFile: identityFile.trim() } : {}),
        },
      });
      setReport(result);
      toast({
        title: result.inSync ? 'No drift detected' : 'Drift detected',
        description: result.inSync
          ? `${result.summary.matched} services match the canvas.`
          : `${result.changes.length} difference(s) · score ${result.score}%.`,
        variant: result.inSync ? 'success' : 'default',
      });
    } catch (error) {
      toast({
        title: 'Discovery failed',
        description: error instanceof Error ? error.message : String(error),
        variant: 'error',
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        onOpenChange(value);
        if (!value) setReport(null);
      }}
    >
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-primary" /> Discover deployed infrastructure
          </DialogTitle>
          <DialogDescription>
            Connect to <span className="font-medium text-foreground">{projectName}</span> over SSH to inventory
            containers, networks and volumes, then diff them against the canvas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-md border border-warning/40 bg-warning/5 p-3 text-xs text-warning">
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Discovery is read-only: it runs <code className="font-mono">docker ps</code>,{' '}
              <code className="font-mono">docker network ls</code> and <code className="font-mono">docker volume ls</code>{' '}
              over SSH with your local agent or identity file. Use a host you own.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="discovery-host">Host</Label>
              <Input
                id="discovery-host"
                required
                placeholder="172.18.52.11"
                value={host}
                onChange={(event) => setHost(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="discovery-user">SSH user</Label>
              <Input
                id="discovery-user"
                required
                value={user}
                onChange={(event) => setUser(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="discovery-port">SSH port</Label>
              <Input
                id="discovery-port"
                type="number"
                min={1}
                max={65535}
                placeholder="22"
                value={port}
                onChange={(event) => setPort(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="discovery-identity">Identity file (optional)</Label>
              <Input
                id="discovery-identity"
                placeholder="~/.ssh/id_ed25519"
                value={identityFile}
                onChange={(event) => setIdentityFile(event.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted-foreground">
              The API uses <code className="font-mono">BatchMode=yes</code> and a 5s connect timeout. No password prompt
              is available.
            </p>
            <Button type="submit" size="sm" loading={run.isPending} disabled={!host.trim()}>
              <Radar className="h-3.5 w-3.5" /> Run discovery
            </Button>
          </div>
        </form>

        {run.isError ? (
          <div className="mt-4 rounded-md border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
            {run.error instanceof Error ? run.error.message : String(run.error)}
          </div>
        ) : null}

        {report ? (
          <div className="mt-4 max-h-[58vh] overflow-y-auto panel-scroll pr-1">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">saved</Badge>
              <span>Discovery {report.id}</span>
            </div>
            <DriftReportView report={report} />
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
