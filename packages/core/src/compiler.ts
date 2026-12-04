import { buildComponentIndex, dedupeDiagnostics, sanitizeRelativePath } from './graph';
import { validateGraph } from './validation';
import type {
  CompileContext,
  CompileResult,
  CompiledFile,
  Diagnostic,
  InfraGraph,
  InfraPlugin,
  ProjectSnapshot,
} from './types';

export interface CompileOptions {
  outputDir?: string;
  onlyPluginIds?: string[];
}

/**
 * Runs every plugin compiler in deterministic order, validates generated file
 * paths, rejects duplicates and returns all artifacts plus diagnostics.
 */
export async function compileGraph(
  project: ProjectSnapshot,
  graph: InfraGraph,
  plugins: InfraPlugin[],
  options: CompileOptions = {},
): Promise<CompileResult> {
  const components = buildComponentIndex(plugins);
  const validation = validateGraph(graph, components);
  const diagnostics: Diagnostic[] = [...validation.diagnostics];
  const files: CompiledFile[] = [];
  const usedPlugins: string[] = [];

  const hasFatalError = diagnostics.some((entry) => entry.severity === 'error');
  const outputDir = options.outputDir ?? `/tmp/infra-builder/${project.id}`;
  const ctx: CompileContext = {
    project,
    graph,
    nodes: validation.nodes,
    outputDir,
  };

  const enabled = plugins
    .filter((plugin) => plugin.compile)
    .filter((plugin) => !options.onlyPluginIds || options.onlyPluginIds.includes(plugin.manifest.id))
    .sort((a, b) => a.manifest.id.localeCompare(b.manifest.id));

  if (!hasFatalError) {
    for (const plugin of enabled) {
      usedPlugins.push(plugin.manifest.id);
      try {
        const output = await plugin.compile!(ctx);
        for (const diagnostic of output.diagnostics ?? []) {
          diagnostics.push({ ...diagnostic, pluginId: diagnostic.pluginId ?? plugin.manifest.id });
        }
        for (const file of output.files ?? []) {
          const safePath = sanitizeRelativePath(file.path);
          if (!safePath) {
            diagnostics.push({
              severity: 'error',
              code: 'compile.unsafe-path',
              message: `Plugin "${plugin.manifest.id}" generated an unsafe file path: ${file.path}`,
              pluginId: plugin.manifest.id,
            });
            continue;
          }
          if (files.some((existing) => existing.path === safePath)) {
            diagnostics.push({
              severity: 'error',
              code: 'compile.duplicate-file',
              message: `Multiple plugins generated the file "${safePath}".`,
              pluginId: plugin.manifest.id,
            });
            continue;
          }
          files.push({ ...file, path: safePath });
        }
      } catch (error) {
        diagnostics.push({
          severity: 'error',
          code: 'compile.plugin-failed',
          message: `Compiler for plugin "${plugin.manifest.id}" failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
          pluginId: plugin.manifest.id,
        });
      }
    }
  }

  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const uniqueDiagnostics = dedupeDiagnostics(diagnostics);
  const errors = uniqueDiagnostics.filter((entry) => entry.severity === 'error').length;
  const warnings = uniqueDiagnostics.filter((entry) => entry.severity === 'warning').length;
  const services = validation.nodes.filter(
    (node) => !['network', 'storage', 'backup', 'security'].includes(node.definition.category),
  ).length;

  return {
    ok: errors === 0 && files.length > 0,
    files,
    diagnostics: uniqueDiagnostics,
    summary: {
      files: files.length,
      services,
      errors,
      warnings,
      plugins: usedPlugins,
    },
  };
}
