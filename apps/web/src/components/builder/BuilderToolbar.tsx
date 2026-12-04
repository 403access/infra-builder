import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CircleDot,
  CloudOff,
  Play,
  Radar,
  Redo2,
  Save,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { ProjectDetail } from '@infra-builder/api-client';
import { Badge, Button, Spinner, cn } from '@infra-builder/ui';
import { useBuilderStore } from '../../stores/builder';

interface BuilderToolbarProps {
  project: ProjectDetail;
  saving: boolean;
  simulating: boolean;
  compiling: boolean;
  onSave: () => void;
  onSimulate: () => void;
  onCompile: () => void;
  onDiscover: () => void;
}

export function BuilderToolbar({
  project,
  saving,
  simulating,
  compiling,
  onSave,
  onSimulate,
  onCompile,
  onDiscover,
}: BuilderToolbarProps) {
  const dirty = useBuilderStore((state) => state.dirty);
  const undo = useBuilderStore((state) => state.undo);
  const redo = useBuilderStore((state) => state.redo);
  const past = useBuilderStore((state) => state.past.length);
  const future = useBuilderStore((state) => state.future.length);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
      <div className="flex min-w-0 items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Back to projects">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 border-l border-border pl-3">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold">{project.name}</h1>
            <Badge variant={project.environment === 'production' ? 'danger' : 'info'}>{project.environment}</Badge>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            {saving ? (
              <>
                <Spinner className="h-2.5 w-2.5" /> Saving…
              </>
            ) : dirty ? (
              <>
                <CircleDot className="h-2.5 w-2.5 text-warning" /> Unsaved changes
              </>
            ) : (
              <>
                <Check className="h-2.5 w-2.5 text-success" /> Saved
              </>
            )}
            <span>·</span>
            <span>v{project.graph.version}</span>
            <span>·</span>
            <span>{project.graph.nodes.length} components</span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {!dirty && !saving ? (
          <span className="hidden items-center gap-1 text-[10px] text-muted-foreground lg:flex">
            <CloudOff className="h-3 w-3" /> local-first
          </span>
        ) : null}
        <div className="mr-1 flex items-center rounded-md border border-border">
          <Button variant="ghost" size="icon-sm" onClick={undo} disabled={past === 0} aria-label="Undo" title="Undo (Ctrl+Z)">
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={redo} disabled={future === 0} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onDiscover}
          title="Discover the deployed host and diff it with the canvas"
        >
          <Radar className="h-3.5 w-3.5" /> Discover
        </Button>
        <Button variant="outline" size="sm" onClick={onSave} loading={saving} title="Save (Ctrl+S)">
          <Save className="h-3.5 w-3.5" /> Save
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onSimulate}
          loading={simulating}
          title="Simulate (Ctrl+Enter)"
          className={cn(simulating && 'pointer-events-none')}
        >
          <Play className="h-3.5 w-3.5" /> Simulate
        </Button>
        <Button size="sm" onClick={onCompile} loading={compiling} title="Compile (Ctrl+Shift+Enter)">
          <Wand2 className="h-3.5 w-3.5" /> Compile
        </Button>
      </div>
    </header>
  );
}
