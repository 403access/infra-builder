import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GripVertical, Search } from 'lucide-react';
import { CATEGORY_LABELS, type ComponentCategory, type ComponentDefinition } from '@infra-builder/core';
import { Badge, Input, cn } from '@infra-builder/ui';
import { usePlugins } from '../../lib/queries';
import { ComponentIcon, categoryColors } from './icons';

export function Palette({ onAdd }: { onAdd: (definition: ComponentDefinition) => void }) {
  const plugins = usePlugins();
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const definitions =
      plugins.data
        ?.filter((plugin) => plugin.enabled)
        .flatMap((plugin) => plugin.components)
        .filter((definition) => {
          if (!search.trim()) return true;
          const query = search.toLowerCase();
          return (
            definition.title.toLowerCase().includes(query) ||
            definition.description.toLowerCase().includes(query) ||
            definition.type.toLowerCase().includes(query)
          );
        }) ?? [];
    const map = new Map<ComponentCategory, ComponentDefinition[]>();
    for (const definition of definitions) {
      map.set(definition.category, [...(map.get(definition.category) ?? []), definition]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [plugins.data, search]);

  const toggle = (category: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  return (
    <aside className="flex w-[260px] shrink-0 flex-col border-r border-border bg-card/30" aria-label="Component palette">
      <div className="space-y-2 border-b border-border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Components</h2>
          <Badge variant="outline">{groups.reduce((sum, [, items]) => sum + items.length, 0)}</Badge>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search components"
            className="h-8 pl-8 text-xs"
            aria-label="Search components"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2 panel-scroll">
        {plugins.isLoading ? (
          <p className="p-3 text-xs text-muted-foreground">Loading plugins…</p>
        ) : groups.length === 0 ? (
          <p className="p-3 text-xs text-muted-foreground">No components match “{search}”.</p>
        ) : (
          groups.map(([category, items]) => {
            const isCollapsed = collapsed.has(category);
            return (
              <section key={category} className="mb-1">
                <button
                  onClick={() => toggle(category)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent/60"
                >
                  {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: categoryColors[category] ?? '#94a3b8' }}
                  />
                  {CATEGORY_LABELS[category] ?? category}
                  <span className="ml-auto text-[10px] font-normal normal-case text-muted-foreground/70">{items.length}</span>
                </button>
                {!isCollapsed ? (
                  <div className="space-y-1 py-1">
                    {items.map((definition) => (
                      <button
                        key={definition.type}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData('application/infra-component', definition.type);
                          event.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={() => onAdd(definition)}
                        title={`Add ${definition.title}`}
                        data-testid={`palette-${definition.type}`}
                        className={cn(
                          'group flex w-full cursor-grab items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-accent/70 active:cursor-grabbing',
                        )}
                      >
                        <span
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background"
                          style={{ color: definition.color ?? categoryColors[definition.category] }}
                        >
                          <ComponentIcon name={definition.icon} className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{definition.title}</span>
                          <span className="mt-0.5 line-clamp-2 block text-[10px] leading-snug text-muted-foreground">
                            {definition.description}
                          </span>
                        </span>
                        <GripVertical className="mt-1.5 h-3 w-3 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })
        )}
      </div>
      <div className="border-t border-border p-3 text-[10px] leading-relaxed text-muted-foreground">
        Drag a component onto the canvas, or click to add it near the centre.
      </div>
    </aside>
  );
}
