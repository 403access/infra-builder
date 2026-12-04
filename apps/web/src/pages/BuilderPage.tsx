import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Wand2 } from 'lucide-react';
import type { Viewport } from '@xyflow/react';
import type { ComponentDefinition, Diagnostic } from '@infra-builder/core';
import type { CompileResponse, SimulateResponse } from '@infra-builder/api-client';
import { Button, EmptyState, Spinner } from '@infra-builder/ui';
import { useCompile, usePlugins, useProject, useSaveGraph, useSimulate } from '../lib/queries';
import { useBuilderStore } from '../stores/builder';
import { toast } from '../stores/toast';
import { BuilderToolbar } from '../components/builder/BuilderToolbar';
import { Palette } from '../components/builder/Palette';
import { BuilderCanvas, type NodeDiagnostics } from '../components/builder/BuilderCanvas';
import { Inspector } from '../components/builder/Inspector';
import { BottomPanel } from '../components/builder/BottomPanel';
import { DiscoveryDialog } from '../components/drift/DiscoveryDialog';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function BuilderPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const project = useProject(projectId);
  const plugins = usePlugins();
  const save = useSaveGraph(projectId ?? '');
  const simulate = useSimulate(projectId ?? '');
  const compile = useCompile(projectId ?? '');

  const [simulation, setSimulation] = useState<SimulateResponse>();
  const [compilation, setCompilation] = useState<CompileResponse>();
  const [running, setRunning] = useState<'simulate' | 'compile' | null>(null);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const viewportRef = useRef<Viewport>({ x: 0, y: 0, zoom: 1 });
  const loadedRef = useRef<string | null>(null);

  const load = useBuilderStore((state) => state.load);
  const nodes = useBuilderStore((state) => state.nodes);
  const edges = useBuilderStore((state) => state.edges);
  const dirty = useBuilderStore((state) => state.dirty);
  const loaded = useBuilderStore((state) => state.loaded);
  const addNode = useBuilderStore((state) => state.addNode);
  const markSaved = useBuilderStore((state) => state.markSaved);
  const undo = useBuilderStore((state) => state.undo);
  const redo = useBuilderStore((state) => state.redo);
  const selectNode = useBuilderStore((state) => state.selectNode);

  useEffect(() => {
    if (!project.data || loadedRef.current === project.data.id) return;
    loadedRef.current = project.data.id;
    load(project.data.id, project.data.graph);
    viewportRef.current = project.data.graph.viewport;
    setSimulation(undefined);
    setCompilation(undefined);
  }, [project.data, load]);

  const definitions = useMemo(() => {
    const map = new Map<string, ComponentDefinition>();
    for (const plugin of plugins.data ?? []) {
      if (!plugin.enabled) continue;
      for (const definition of plugin.components) map.set(definition.type, definition);
    }
    return map;
  }, [plugins.data]);

  const diagnosticsByNode = useMemo(() => {
    const map = new Map<string, NodeDiagnostics>();
    for (const diagnostic of simulation?.diagnostics ?? []) {
      if (!diagnostic.nodeId) continue;
      const current = map.get(diagnostic.nodeId) ?? { errors: 0, warnings: 0 };
      if (diagnostic.severity === 'error') current.errors += 1;
      if (diagnostic.severity === 'warning') current.warnings += 1;
      map.set(diagnostic.nodeId, current);
    }
    return map;
  }, [simulation]);

  const saveNow = useCallback(async () => {
    const state = useBuilderStore.getState();
    if (!state.loaded || !projectId) return;
    await save.mutateAsync({
      nodes: state.nodes,
      edges: state.edges,
      viewport: viewportRef.current,
      label: 'autosave',
    });
    state.markSaved();
  }, [projectId, save.mutateAsync]);

  useEffect(() => {
    if (!dirty || !loaded || !projectId) return;
    const timer = setTimeout(() => {
      void saveNow().catch((error) => {
        toast({ title: 'Autosave failed', description: errorMessage(error), variant: 'error' });
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [dirty, loaded, projectId, nodes, edges, saveNow]);

  const handleSimulate = useCallback(async () => {
    if (!projectId) return;
    setRunning('simulate');
    try {
      await saveNow();
      const result = await simulate.mutateAsync();
      setSimulation(result);
      toast({
        title: result.ok ? 'Simulation passed' : 'Simulation found blocking errors',
        description: `${result.summary.readiness}% readiness · ${result.summary.errors} errors · ${result.summary.warnings} warnings`,
        variant: result.ok ? 'success' : 'error',
      });
    } catch (error) {
      toast({ title: 'Simulation failed', description: errorMessage(error), variant: 'error' });
    } finally {
      setRunning(null);
    }
  }, [projectId, saveNow, simulate]);

  const handleCompile = useCallback(async () => {
    if (!projectId) return;
    setRunning('compile');
    try {
      await saveNow();
      const result = await compile.mutateAsync();
      setCompilation(result);
      toast({
        title: result.ok ? `Compiled ${result.files.length} artifacts` : 'Compilation blocked',
        description: result.ok
          ? 'Review the generated files in the console below.'
          : `${result.summary.errors} error(s) must be fixed before artifacts can be generated.`,
        variant: result.ok ? 'success' : 'error',
      });
    } catch (error) {
      toast({ title: 'Compilation failed', description: errorMessage(error), variant: 'error' });
    } finally {
      setRunning(null);
    }
  }, [projectId, saveNow, compile]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveNow().catch((error) => toast({ title: 'Save failed', description: errorMessage(error), variant: 'error' }));
      }
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        void (event.shiftKey ? handleCompile() : handleSimulate());
      }
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [saveNow, handleCompile, handleSimulate, undo, redo]);

  if (project.isLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner /> Loading project…
      </div>
    );
  }

  if (project.isError || !project.data) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={<ArrowLeft className="h-6 w-6" />}
          title="Project not found"
          description="The project may have been deleted, or the API is unavailable."
          action={
            <Button asChild>
              <Link to="/">Back to projects</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const serverIp = project.data.settings?.serverIp;
  const defaultHost = typeof serverIp === 'string' ? serverIp : undefined;

  return (
    <div className="flex h-full flex-col">
      <BuilderToolbar
        project={project.data}
        saving={save.isPending}
        simulating={running === 'simulate'}
        compiling={running === 'compile'}
        onSave={() => void saveNow().catch((error) => toast({ title: 'Save failed', description: errorMessage(error), variant: 'error' }))}
        onSimulate={() => void handleSimulate()}
        onCompile={() => void handleCompile()}
        onDiscover={() => setDiscoverOpen(true)}
      />
      {projectId ? (
        <DiscoveryDialog
          projectId={projectId}
          projectName={project.data.name}
          {...(defaultHost ? { defaultHost } : {})}
          open={discoverOpen}
          onOpenChange={setDiscoverOpen}
        />
      ) : null}
      <div className="flex min-h-0 flex-1">
        <Palette
          onAdd={(definition) => {
            const offset = nodes.length % 4;
            addNode(definition, { x: 40 + (offset % 2) * 230, y: 90 + Math.floor(offset / 2) * 170 });
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            <BuilderCanvas
              definitions={definitions}
              diagnostics={diagnosticsByNode}
              defaultViewport={project.data.graph.nodes.length > 0 ? project.data.graph.viewport : undefined}
              onViewportChange={(viewport) => {
                viewportRef.current = viewport;
              }}
            />
          </div>
          <BottomPanel
            simulation={simulation}
            compilation={compilation}
            running={running}
            dirty={dirty}
            onSimulate={() => void handleSimulate()}
            onCompile={() => void handleCompile()}
            onSelectNode={selectNode}
          />
        </div>
        <Inspector definitions={definitions} diagnostics={(simulation?.diagnostics ?? []) as Diagnostic[]} />
      </div>
    </div>
  );
}
