import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as schema from './schema';
import { migrate } from './migrate';

export const REPO_ROOT = join(import.meta.dir, '..', '..', '..');

export function defaultDatabasePath(): string {
  return process.env.INFRA_DB_PATH ?? join(REPO_ROOT, 'apps', 'api', 'data', 'infra.db');
}

export function createDatabase(path = defaultDatabasePath()) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const sqlite = new Database(path, { create: true });
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}

export function initializeDatabase(path = defaultDatabasePath()) {
  const connection = createDatabase(path);
  migrate(connection.sqlite);
  return connection;
}

export type AppDatabase = ReturnType<typeof createDatabase>['db'];
export type AppSqlite = ReturnType<typeof createDatabase>['sqlite'];

export { schema, migrate };
export * from './schema';
export { seedDemo } from './seed';
