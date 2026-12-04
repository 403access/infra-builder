import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Trash2 } from 'lucide-react';
import type { LogLine } from '@infra-builder/api-client';
import { Badge, Button, Input, cn } from '@infra-builder/ui';
import { useOpsStore } from '../../stores/ops';

const EMPTY: LogLine[] = [];

const levelColors: Record<string, string> = {
  debug: 'text-muted-foreground',
  info: 'text-sky-600 dark:text-sky-400',
  warn: 'text-warning',
  error: 'text-danger',
};

export function LogTerminal({ instanceId, services }: { instanceId: string; services: string[] }) {
  const logs = useOpsStore((state) => state.logs[instanceId] ?? EMPTY);
  const paused = useOpsStore((state) => state.paused[instanceId] ?? false);
  const setPaused = useOpsStore((state) => state.setPaused);
  const clearLogs = useOpsStore((state) => state.clearLogs);
  const [service, setService] = useState('all');
  const [search, setSearch] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const filtered = logs.filter((line) => {
    if (service !== 'all' && line.service !== service) return false;
    if (search && !line.message.toLowerCase().includes(search.toLowerCase()) && !line.service.includes(search)) return false;
    return true;
  });

  useEffect(() => {
    if (!paused && bottomRef.current) {
      bottomRef.current.scrollIntoView?.({ block: 'end' });
    }
  }, [filtered.length, paused]);

  const download = () => {
    const content = filtered.map((line) => `${line.timestamp} [${line.level}] ${line.service}: ${line.message}`).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${instanceId}-logs.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-slate-50 dark:bg-[#070b12]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card/60 px-3 py-2">
        <select
          aria-label="Filter by service"
          value={service}
          onChange={(event) => setService(event.target.value)}
          className="h-7 rounded border border-input bg-background px-2 text-[11px]"
        >
          <option value="all">All services</option>
          {services.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <Input
          aria-label="Search logs"
          placeholder="Search logs…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-7 w-44 text-[11px]"
        />
        <Badge variant={paused ? 'warning' : 'success'}>{paused ? 'paused' : 'streaming'}</Badge>
        <span className="text-[10px] text-muted-foreground">{filtered.length} lines</span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={() => setPaused(instanceId, !paused)} aria-label={paused ? 'Resume logs' : 'Pause logs'}>
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={download} aria-label="Download logs">
            <Download className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => clearLogs(instanceId)} aria-label="Clear logs">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed panel-scroll">
        {filtered.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">Waiting for log lines…</p>
        ) : (
          filtered.map((line) => (
            <div key={line.id} className="flex gap-2 rounded px-1 py-0.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03]">
              <span className="shrink-0 text-muted-foreground/60">{line.timestamp.slice(11, 23)}</span>
              <span className={cn('w-16 shrink-0 uppercase', levelColors[line.level])}>{line.level}</span>
              <span className="w-24 shrink-0 truncate text-primary/80">{line.service}</span>
              <span className="min-w-0 break-all text-foreground/90">{line.message}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
