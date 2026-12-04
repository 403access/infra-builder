import { compileGraph, type CompileOptions } from './compiler';
import { simulateGraph } from './simulator';
import { runAudit } from './audit';
import { buildComponentIndex, type ComponentRef } from './graph';
import { validateGraph } from './validation';
import type {
  AuditReport,
  CollectContext,
  Collector,
  ComponentDefinition,
  CompileResult,
  InfraGraph,
  InfraPlugin,
  PluginAction,
  PluginListing,
  ProjectSnapshot,
  SimulationResult,
  SystemFact,
} from './types';

export class PluginError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PluginError';
  }
}

export interface RegisteredAction {
  pluginId: string;
  action: PluginAction;
}

export interface RegisteredCollector {
  pluginId: string;
  collector: Collector;
}

/**
 * Central plugin host. Every capability is optional, which keeps the platform
 * extensible without forcing plugins to implement the whole surface area.
 */
export class PluginRegistry {
  private readonly plugins = new Map<string, InfraPlugin>();

  register(plugin: InfraPlugin): void {
    const { id, name, version } = plugin.manifest;
    if (!id.match(/^[a-z0-9][a-z0-9-_.]*$/)) {
      throw new PluginError('plugin.invalid-id', `Plugin id "${id}" is invalid.`);
    }
    if (this.plugins.has(id)) {
      throw new PluginError('plugin.duplicate', `Plugin "${id}" is already registered.`);
    }
    const existingTypes = new Map(
      this.components().map(({ definition }) => [definition.type, definition]),
    );
    for (const definition of plugin.components ?? []) {
      if (existingTypes.has(definition.type)) {
        throw new PluginError(
          'plugin.duplicate-component',
          `Component type "${definition.type}" is already provided by another plugin.`,
        );
      }
      if (!definition.type.startsWith(`${id.split('-')[0]}.`) && !definition.type.includes('.')) {
        throw new PluginError(
          'plugin.invalid-component-type',
          `Component type "${definition.type}" must be namespaced, e.g. "docker.service".`,
        );
      }
      const keys = new Set<string>();
      for (const property of definition.properties) {
        if (keys.has(property.key)) {
          throw new PluginError(
            'plugin.duplicate-property',
            `Component "${definition.type}" has a duplicate property "${property.key}".`,
          );
        }
        keys.add(property.key);
      }
    }
    if (plugin.auditRules) {
      const ruleIds = new Set<string>();
      for (const rule of plugin.auditRules) {
        if (ruleIds.has(rule.id)) {
          throw new PluginError(
            'plugin.duplicate-rule',
            `Plugin "${id}" declares audit rule "${rule.id}" twice.`,
          );
        }
        ruleIds.add(rule.id);
      }
    }
    this.plugins.set(id, { ...plugin, manifest: { ...plugin.manifest, name, version } });
  }

  registerAll(plugins: InfraPlugin[]): this {
    for (const plugin of plugins) this.register(plugin);
    return this;
  }

  unregister(id: string): boolean {
    return this.plugins.delete(id);
  }

  get(id: string): InfraPlugin | undefined {
    return this.plugins.get(id);
  }

  plugins_(): InfraPlugin[] {
    return [...this.plugins.values()];
  }

  manifests() {
    return this.plugins_().map((plugin) => plugin.manifest);
  }

  list(): PluginListing[] {
    return this.plugins_()
      .map((plugin) => ({
        manifest: plugin.manifest,
        components: plugin.components ?? [],
        auditRuleCount: plugin.auditRules?.length ?? 0,
        actionCount: plugin.actions?.length ?? 0,
      }))
      .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));
  }

  components(): { pluginId: string; definition: ComponentDefinition }[] {
    return this.plugins_().flatMap((plugin) =>
      (plugin.components ?? []).map((definition) => ({
        pluginId: plugin.manifest.id,
        definition,
      })),
    );
  }

  componentIndex(): Map<string, ComponentRef> {
    return buildComponentIndex(this.plugins_());
  }

  collectors(): RegisteredCollector[] {
    return this.plugins_().flatMap((plugin) =>
      (plugin.collectors ?? []).map((collector) => ({ pluginId: plugin.manifest.id, collector })),
    );
  }

  actions(): RegisteredAction[] {
    return this.plugins_().flatMap((plugin) =>
      (plugin.actions ?? []).map((action) => ({ pluginId: plugin.manifest.id, action })),
    );
  }

  async collect(ctx: CollectContext): Promise<SystemFact[]> {
    const facts: SystemFact[] = [];
    for (const { pluginId, collector } of this.collectors()) {
      try {
        facts.push(...(await collector.collect(ctx)));
      } catch (error) {
        facts.push({
          id: `${pluginId}:${collector.id}:error`,
          source: pluginId,
          collector: collector.id,
          key: 'collector_error',
          label: `${collector.label} could not be collected`,
          value: error instanceof Error ? error.message : String(error),
          status: 'warning',
        });
      }
    }
    return facts;
  }

  validate(graph: InfraGraph) {
    return validateGraph(graph, this.componentIndex());
  }

  compile(project: ProjectSnapshot, graph: InfraGraph, options?: CompileOptions): Promise<CompileResult> {
    return compileGraph(project, graph, this.plugins_(), options);
  }

  simulate(project: ProjectSnapshot, graph: InfraGraph): Promise<SimulationResult> {
    return simulateGraph(project, graph, this.plugins_());
  }

  audit(project: ProjectSnapshot, graph: InfraGraph, facts: SystemFact[] = []): AuditReport {
    return runAudit(project, graph, this.plugins_(), facts);
  }
}

export function createRegistry(plugins: InfraPlugin[] = []): PluginRegistry {
  return new PluginRegistry().registerAll(plugins);
}
