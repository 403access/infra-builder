import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createDatabase, initializeDatabase, seedDemo } from '../src/index';
import { graphs, projects } from '../src/schema';

describe('database', () => {
  test('migrates an in-memory database', () => {
    const { db, sqlite } = initializeDatabase(':memory:');
    const tables = sqlite
      .query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map((table) => table.name);
    expect(names).toContain('projects');
    expect(names).toContain('graphs');
    expect(names).toContain('audit_runs');
    expect(names).toContain('backup_runs');
    expect(names).toContain('schema_migrations');
    sqlite.close();
  });

  test('inserts and reads a project with its graph', () => {
    const { db, sqlite } = initializeDatabase(':memory:');
    const now = new Date();
    db.insert(projects)
      .values({
        id: 'p1',
        name: 'Test',
        environment: 'test',
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(graphs)
      .values({
        projectId: 'p1',
        nodesJson: '[{"id":"n1"}]',
        edgesJson: '[]',
        updatedAt: now,
      })
      .run();

    const project = db.select().from(projects).where(eq(projects.id, 'p1')).get();
    expect(project?.name).toBe('Test');
    const graph = db.select().from(graphs).where(eq(graphs.projectId, 'p1')).get();
    expect(JSON.parse(graph?.nodesJson ?? '[]')).toHaveLength(1);
    sqlite.close();
  });

  test('seeds a demo workspace exactly once', () => {
    const { db, sqlite } = initializeDatabase(':memory:');
    const first = seedDemo(db);
    const second = seedDemo(db);
    expect(first.seeded).toBe(true);
    expect(second.seeded).toBe(false);
    expect(db.select().from(projects).all()).toHaveLength(1);
    expect(db.select().from(graphs).all()).toHaveLength(1);
    expect(db.select().from(projects).get()?.name).toBe('Acme Commerce Platform');
    sqlite.close();
  });

  test('cascades graph deletion when a project is deleted', () => {
    const { db, sqlite } = initializeDatabase(':memory:');
    seedDemo(db);
    db.delete(projects).where(eq(projects.id, 'proj_acme')).run();
    expect(db.select().from(graphs).all()).toHaveLength(0);
    sqlite.close();
  });

  test('supports file databases and re-running migrations', () => {
    const path = `${process.env.TEMP ?? '/tmp'}/infra-builder-db-test-${crypto.randomUUID()}.db`;
    const first = initializeDatabase(path);
    first.db.insert(projects)
      .values({
        id: 'persisted',
        name: 'Persisted',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .run();
    first.sqlite.close();

    const second = initializeDatabase(path);
    expect(second.db.select().from(projects).all()).toHaveLength(1);
    second.sqlite.close();

    const cleanup = createDatabase(path);
    cleanup.sqlite.close();
  });
});
