import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clipboard,
  Download,
  FileCode2,
  Info,
  Play,
  Wand2,
} from 'lucide-react';
import type { SimulateResponse, CompileResponse } from '@infra-builder/api-client';
import type { Diagnostic } from '@infra-builder/core';
import { Badge, Button, EmptyState, Progress, cn } from '@infra-builder/ui';
import { formatDuration, readinessLabel } from '../../lib/format';
import { toast } from '../../stores/toast';

interface BottomPanelProps {
  simulation?: SimulateResponse;
  compilation?: CompileResponse;
  running: 'simulate' | 'compile' | null;
  dirty: boolean;
  onSimulate: () => void;
  onCompile: () => void;
  onSelectNode: (id: string) => void;
}

export function BottomPanel({
  simulation,
  compilation,
  running,
  dirty,
  onSimulate,
  onCompile,
  onSelectNode,
}: BottomPanelProps) {
  const [tab, setTab] = useState<'simulation' | 'artifacts'>('simulation');
  const [collapsed, setCollapsed] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  useEffect(() => {
    if (compilation?.files.length) {
      setSelectedFile(compilation.files[0]?.path ?? null);
    }
  }, [compilation]);

  useEffect(() => {
    if (simulation || compilation) setCollapsed(false);
  }, [simulation, compilation]);

  const activeFile = compilation?.files.find((file) => file.path === selectedFile);

  if (collapsed) {
    return (
      <div className="flex h-10 shrink-0 items-center justify-between border-t border-border bg-card/50 px-3 text-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCollapsed(false)}
            className="flex items-center gap-1.5 rounded px-1.5 py-1 font-medium hover:bg-accent"
          >
            <ChevronUp className="h-3.5 w-3.5" /> Console
          </button>
          {simulation ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <span className={cn('font-semibold', simulation.summary.errors > 0 ? 'text-danger' : 'text-success')}>
                {simulation.summary.readiness}% ready
              </span>
              <span>· {simulation.summary.errors} errors</span>
              <span>· {simulation.summary.warnings} warnings</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Run a simulation to validate your topology.</span>
          )}
          {compilation ? <Badge variant="success">{compilation.files.length} artifacts</Badge> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={onSimulate} loading={running === 'simulate'}>
            <Play className="h-3.5 w-3.5" /> Simulate
          </Button>
          <Button size="sm" variant="secondary" onClick={onCompile} loading={running === 'compile'}>
            <Wand2 className="h-3.5 w-3.5" /> Compile
          </Button>
          <button onClick={() => setCollapsed(false)} aria-label="Expand console" className="rounded p-1 hover:bg-accent">
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="flex h-[300px] shrink-0 flex-col border-t border-border bg-card/50" aria-label="Build console">
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
        <div className="flex items-center gap-1">
          <TabButton active={tab === 'simulation'} onClick={() => setTab('simulation')}>
            Simulation
            {simulation ? (
              <Badge variant={simulation.summary.errors > 0 ? 'danger' : 'success'} className="ml-1">
                {simulation.summary.errors > 0 ? 'failed' : simulation.ok ? 'passed' : 'review'}
              </Badge>
            ) : null}
          </TabButton>
          <TabButton active={tab === 'artifacts'} onClick={() => setTab('artifacts')}>
            Artifacts
            {compilation ? <Badge variant="outline" className="ml-1">{compilation.files.length}</Badge> : null}
          </TabButton>
          {dirty ? <span className="ml-2 text-[10px] text-warning">Unsaved changes</span> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={onSimulate} loading={running === 'simulate'}>
            <Play className="h-3.5 w-3.5" /> Simulate
          </Button>
          <Button size="sm" variant="secondary" onClick={onCompile} loading={running === 'compile'}>
            <Wand2 className="h-3.5 w-3.5" /> Compile
          </Button>
          <button onClick={() => setCollapsed(true)} aria-label="Collapse console" className="rounded p-1 hover:bg-accent">
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'simulation' ? (
          simulation ? (
            <div className="grid h-full grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <div className="min-h-0 overflow-y-auto border-r border-border p-4 panel-scroll">
                <div className="flex items-center gap-4">
                  <Readiness value={simulation.summary.readiness} />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Estimated cost</p>
                    <p className="text-lg font-semibold">${simulation.summary.estimatedMonthlyCostUsd}/mo</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {simulation.resources.memoryMb} MB · {simulation.resources.cpu} vCPU · {simulation.resources.storageGb} GB ·{' '}
                      {formatDuration(simulation.durationMs)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5">
                  {simulation.diagnostics.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 p-3 text-xs text-success">
                      <Check className="h-3.5 w-3.5" /> All checks passed.
                    </div>
                  ) : (
                    simulation.diagnostics.map((diagnostic, index) => (
                      <DiagnosticRow
                        key={`${diagnostic.code}-${index}`}
                        diagnostic={diagnostic}
                        onSelectNode={onSelectNode}
                      />
                    ))
                  )}
                </div>
              </div>
              <div className="min-h-0 overflow-y-auto p-4 panel-scroll">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Execution timeline</p>
                <div className="space-y-2">
                  {simulation.timeline.map((step) => (
                    <div key={step.id} className="flex items-start gap-2 text-xs">
                      <span
                        className={cn(
                          'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                          step.status === 'passed'
                            ? 'bg-success'
                            : step.status === 'warning'
                              ? 'bg-warning'
                              : 'bg-danger',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium">{step.label}</span>
                          {step.durationMs ? (
                            <span className="text-[10px] text-muted-foreground">{step.durationMs} ms</span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{step.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {simulation.ports.length > 0 ? (
                  <div className="mt-4">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Published ports</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[...new Set(simulation.ports.map((port) => `${port.port}/${port.protocol}`))].sort().map((port) => (
                        <Badge key={port} variant="outline">
                          {port}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <EmptyState
              className="h-full rounded-none border-0"
              icon={<Play className="h-6 w-6" />}
              title="No simulation yet"
              description="Validate structure, ports, resources, security and backup coverage before compiling."
              action={
                <Button size="sm" onClick={onSimulate} loading={running === 'simulate'}>
                  <Play className="h-3.5 w-3.5" /> Run simulation
                </Button>
              }
            />
          )
        ) : compilation ? (
          <div className="grid h-full grid-cols-[240px_minmax(0,1fr)]">
            <div className="min-h-0 overflow-y-auto border-r border-border p-2 panel-scroll">
              <div className="mb-2 px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                {compilation.files.length} files
              </div>
              {compilation.files.map((file) => (
                <button
                  key={file.path}
                  onClick={() => setSelectedFile(file.path)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px]',
                    selectedFile === file.path ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent',
                  )}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{file.path}</span>
                </button>
              ))}
            </div>
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-muted-foreground">{activeFile?.path ?? 'No file selected'}</span>
                  {compilation.ok ? <Badge variant="success">success</Badge> : <Badge variant="danger">failed</Badge>}
                </div>
                {activeFile ? (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await navigator.clipboard.writeText(activeFile.content);
                        toast({ title: 'Copied to clipboard', variant: 'success' });
                      }}
                    >
                      <Clipboard className="h-3.5 w-3.5" /> Copy
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const blob = new Blob([activeFile.content], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const anchor = document.createElement('a');
                        anchor.href = url;
                        anchor.download = activeFile.path.split('/').pop() ?? 'artifact.txt';
                        anchor.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : null}
              </div>
              <pre className="min-h-0 flex-1 overflow-auto bg-background/70 p-4 font-mono text-[11px] leading-relaxed panel-scroll">
                {activeFile?.content ?? ''}
              </pre>
              {compilation.diagnostics.length > 0 ? (
                <div className="max-h-24 shrink-0 overflow-y-auto border-t border-border p-2">
                  {compilation.diagnostics.map((diagnostic, index) => (
                    <DiagnosticRow key={`${diagnostic.code}-${index}`} diagnostic={diagnostic} compact />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <EmptyState
            className="h-full rounded-none border-0"
            icon={<Wand2 className="h-6 w-6" />}
            title="Nothing compiled yet"
            description="Generate a Docker Compose bundle, nginx config, environment file and README."
            action={
              <Button size="sm" onClick={onCompile} loading={running === 'compile'}>
                <Wand2 className="h-3.5 w-3.5" /> Compile project
              </Button>
            }
          />
        )}
      </div>
    </section>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center rounded px-2.5 py-1 text-xs font-medium transition-colors',
        active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function Readiness({ value }: { value: number }) {
  return (
    <div className="shrink-0 text-center">
      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-4 border-border">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(${value >= 90 ? 'hsl(152 69% 45%)' : value >= 70 ? 'hsl(38 92% 55%)' : 'hsl(0 72% 58%)'} ${value * 3.6}deg, transparent 0deg)`,
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))',
          }}
        />
        <span className="relative text-lg font-semibold">{value}</span>
      </div>
      <p className="mt-1 text-[10px] font-medium text-muted-foreground">{readinessLabel(value)}</p>
      <Progress value={value} className="mt-1 w-16" />
    </div>
  );
}

function DiagnosticRow({
  diagnostic,
  onSelectNode,
  compact,
}: {
  diagnostic: Diagnostic;
  onSelectNode?: (id: string) => void;
  compact?: boolean;
}) {
  const Icon =
    diagnostic.severity === 'error' ? CircleAlert : diagnostic.severity === 'warning' ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs',
        diagnostic.severity === 'error'
          ? 'border-danger/25 bg-danger/5'
          : diagnostic.severity === 'warning'
            ? 'border-warning/25 bg-warning/5'
            : 'border-border bg-background/40',
        compact && 'text-[11px]',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 h-3.5 w-3.5 shrink-0',
          diagnostic.severity === 'error'
            ? 'text-danger'
            : diagnostic.severity === 'warning'
              ? 'text-warning'
              : 'text-sky-600 dark:text-sky-400',
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{diagnostic.message}</p>
        {diagnostic.remediation && !compact ? (
          <p className="mt-0.5 text-[11px] text-muted-foreground">{diagnostic.remediation}</p>
        ) : null}
      </div>
      {diagnostic.nodeId && onSelectNode ? (
        <button
          onClick={() => onSelectNode(diagnostic.nodeId!)}
          className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
        >
          focus
        </button>
      ) : null}
    </div>
  );
}
