import { useMemo } from 'react';
import {
  ArrowRight,
  CircleAlert,
  ExternalLink,
  Info,
  Network,
  Settings2,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type {
  ComponentDefinition,
  Diagnostic,
  JsonValue,
  PropertyDefinition,
} from '@infra-builder/core';
import {
  Badge,
  Button,
  Input,
  Label,
  Select,
  Switch,
  Textarea,
  cn,
} from '@infra-builder/ui';
import { useBuilderStore } from '../../stores/builder';
import { ComponentIcon, categoryColors } from './icons';

interface InspectorProps {
  definitions: Map<string, ComponentDefinition>;
  diagnostics: Diagnostic[];
}

export function Inspector({ definitions, diagnostics }: InspectorProps) {
  const node = useBuilderStore((state) =>
    state.nodes.find((candidate) => candidate.id === state.selectedNodeId),
  );
  const edge = useBuilderStore((state) =>
    state.edges.find((candidate) => candidate.id === state.selectedEdgeId),
  );
  const updateProperties = useBuilderStore((state) => state.updateProperties);
  const updateNodeData = useBuilderStore((state) => state.updateNodeData);
  const removeNode = useBuilderStore((state) => state.removeNode);
  const removeEdge = useBuilderStore((state) => state.removeEdge);
  const selectNode = useBuilderStore((state) => state.selectNode);
  const nodes = useBuilderStore((state) => state.nodes);

  const definition = node ? definitions.get(node.type) : undefined;
  const nodeDiagnostics = useMemo(
    () => (node ? diagnostics.filter((entry) => entry.nodeId === node.id) : []),
    [diagnostics, node],
  );

  if (edge) {
    return (
      <aside className="flex w-[340px] shrink-0 flex-col border-l border-border bg-card/30">
        <div className="border-b border-border p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Connection</h2>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="truncate font-medium">
              {nodes.find((candidate) => candidate.id === edge.source)?.data.label ?? edge.source}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">
              {nodes.find((candidate) => candidate.id === edge.target)?.data.label ?? edge.target}
            </span>
          </div>
        </div>
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Kind</span>
            <Badge variant="secondary">{edge.kind ?? 'traffic'}</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Edge id</span>
            <code className="text-[10px] text-muted-foreground">{edge.id}</code>
          </div>
          <p className="rounded-md border border-border bg-background/60 p-3 text-xs text-muted-foreground">
            Traffic edges describe request flow. Dependency edges control start order and cycle checks. Volume and backup
            edges describe data relationships.
          </p>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              removeEdge(edge.id);
              selectNode(null);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove connection
          </Button>
        </div>
      </aside>
    );
  }

  if (!node || !definition) {
    return (
      <aside className="flex w-[340px] shrink-0 flex-col items-center justify-center gap-3 border-l border-border bg-card/30 p-8 text-center">
        <div className="rounded-full border border-border bg-background p-3 text-muted-foreground">
          <Settings2 className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-medium">Nothing selected</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Select a component to edit its configuration, or click a connection to inspect it.
          </p>
        </div>
      </aside>
    );
  }

  const groups = groupProperties(definition);
  const plugin = definition.type.split('.')[0];
  const color = definition.color ?? categoryColors[definition.category];

  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-border bg-card/30" aria-label="Inspector">
      <div className="flex items-start justify-between gap-2 border-b border-border p-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background"
            style={{ color }}
          >
            <ComponentIcon name={definition.icon} className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{definition.title}</h2>
            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{definition.type}</p>
          </div>
        </div>
        <Badge variant="outline">{plugin}</Badge>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto panel-scroll">
        <section className="space-y-3 border-b border-border p-4">
          <div className="space-y-1.5">
            <Label htmlFor="node-label">Name</Label>
            <Input
              id="node-label"
              value={node.data.label}
              maxLength={120}
              onChange={(event) => updateNodeData(node.id, { label: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="node-notes">Notes</Label>
            <Textarea
              id="node-notes"
              value={node.data.notes ?? ''}
              placeholder="Operational context, owners, runbooks…"
              className="min-h-[60px] text-xs"
              onChange={(event) => updateNodeData(node.id, { notes: event.target.value })}
            />
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{definition.description}</p>
        </section>

        {[...groups.entries()].map(([group, properties]) => (
          <section key={group} className="space-y-3 border-b border-border p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</h3>
            {properties.map((property) => (
              <PropertyField
                key={property.key}
                property={property}
                value={node.data.properties[property.key] ?? property.default ?? ''}
                onChange={(value) => updateProperties(node.id, { [property.key]: value })}
              />
            ))}
          </section>
        ))}

        {nodeDiagnostics.length > 0 ? (
          <section className="space-y-2 border-b border-border p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Findings ({nodeDiagnostics.length})
            </h3>
            {nodeDiagnostics.map((diagnostic, index) => (
              <div
                key={`${diagnostic.code}-${index}`}
                className={cn(
                  'rounded-md border p-2.5 text-xs',
                  diagnostic.severity === 'error'
                    ? 'border-danger/30 bg-danger/5'
                    : diagnostic.severity === 'warning'
                      ? 'border-warning/30 bg-warning/5'
                      : 'border-border bg-background/60',
                )}
              >
                <div className="flex items-start gap-2">
                  {diagnostic.severity === 'error' ? (
                    <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
                  ) : diagnostic.severity === 'warning' ? (
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                  )}
                  <div>
                    <p className="font-medium">{diagnostic.message}</p>
                    {diagnostic.remediation ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">{diagnostic.remediation}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        <section className="space-y-2 p-4">
          <a
            href="https://403access.github.io/infra-builder/docs/plugin-sdk"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 text-xs text-primary hover:underline"
          >
            <ExternalLink className="h-3 w-3" /> Component documentation
          </a>
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Network className="h-3 w-3" />
            {definition.inputs?.length ?? 0} inputs · {definition.outputs?.length ?? 0} outputs · category{' '}
            {definition.category}
          </div>
          <Button variant="destructive" size="sm" className="mt-1 w-full" onClick={() => removeNode(node.id)}>
            <Trash2 className="h-3.5 w-3.5" /> Remove component
          </Button>
        </section>
      </div>
    </aside>
  );
}

function PropertyField({
  property,
  value,
  onChange,
}: {
  property: PropertyDefinition;
  value: JsonValue;
  onChange: (value: JsonValue) => void;
}) {
  const id = `prop-${property.key}`;
  const stringValue = Array.isArray(value) ? value.join('\n') : String(value ?? '');
  const label = (
    <Label htmlFor={id} className="flex items-center gap-1">
      {property.label}
      {property.required ? <span className="text-danger">*</span> : null}
    </Label>
  );

  if (property.type === 'boolean') {
    return (
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label className="normal-case tracking-normal">{property.label}</Label>
          {property.help ? <p className="mt-0.5 text-[10px] text-muted-foreground">{property.help}</p> : null}
        </div>
        <Switch checked={value === true || value === 'true'} onCheckedChange={onChange} label={property.label} />
      </div>
    );
  }

  if (property.type === 'select') {
    return (
      <div className="space-y-1.5">
        {label}
        <Select id={id} aria-label={property.label} value={stringValue} onChange={(event) => onChange(event.target.value)}>
          <option value="">Select…</option>
          {(property.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        {property.help ? <p className="text-[10px] text-muted-foreground">{property.help}</p> : null}
      </div>
    );
  }

  if (property.type === 'textarea' || property.type === 'keyvalue' || property.type === 'multiselect') {
    return (
      <div className="space-y-1.5">
        {label}
        <Textarea
          id={id}
          aria-label={property.label}
          value={stringValue}
          placeholder={property.placeholder}
          className="min-h-[70px] font-mono text-[11px]"
          onChange={(event) => onChange(event.target.value)}
        />
        {property.help ? <p className="text-[10px] text-muted-foreground">{property.help}</p> : null}
      </div>
    );
  }

  const inputType =
    property.type === 'secret' ? 'password' : property.type === 'number' || property.type === 'port' ? 'number' : 'text';

  return (
    <div className="space-y-1.5">
      {label}
      <Input
        id={id}
        aria-label={property.label}
        type={inputType}
        value={stringValue}
        min={property.min}
        max={property.max}
        step={property.step ?? (property.type === 'port' ? 1 : undefined)}
        placeholder={property.placeholder}
        onChange={(event) => {
          const raw = event.target.value;
          if (property.type === 'number' || property.type === 'port') {
            onChange(raw === '' ? '' : Number(raw));
          } else {
            onChange(raw);
          }
        }}
      />
      {property.help ? <p className="text-[10px] text-muted-foreground">{property.help}</p> : null}
    </div>
  );
}

function groupProperties(definition: ComponentDefinition): Map<string, PropertyDefinition[]> {
  const groups = new Map<string, PropertyDefinition[]>();
  for (const property of definition.properties) {
    const group = property.group ?? 'General';
    groups.set(group, [...(groups.get(group) ?? []), property]);
  }
  return groups;
}
