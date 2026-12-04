import type { AppDatabase, AppSqlite } from '@infra-builder/db';
import type { PluginRegistry } from '@infra-builder/core';

export interface AppOptions {
  databasePath?: string;
  database?: AppDatabase;
  sqlite?: AppSqlite;
  registry?: PluginRegistry;
  artifactDir?: string;
  seed?: boolean;
  webOrigin?: string;
}

export interface AppContext {
  db: AppDatabase;
  sqlite: AppSqlite;
  registry: PluginRegistry;
  artifactDir: string;
  webOrigin: string;
  startedAt: number;
}

export interface AppInstance {
  ctx: AppContext;
  fetch(request: Request): Promise<Response>;
  close(): void;
}
