import { initializeDatabase, seedDemo, type AppDatabase, type AppSqlite } from '@infra-builder/db';
import { createRegistry, type InfraPlugin } from '@infra-builder/core';
import { eq } from 'drizzle-orm';
import { plugins as pluginsTable } from '@infra-builder/db';
import type { AppContext, AppInstance, AppOptions } from './context';
import { Router } from './router';
import { errorResponse, json, notFound, withCors } from './http';
import { loadPlugins } from './plugins';
import { registerProjectRoutes } from './routes/projects';
import { registerInstanceRoutes } from './routes/instances';
import { registerSystemInfoRoutes } from './routes/system-info';
import { registerAuditRoutes } from './routes/audits';
import { registerBackupRoutes } from './routes/backups';
import { registerDiscoveryRoutes } from './routes/discovery';

export function createApp(options: AppOptions = {}): AppInstance {
  let db: AppDatabase;
  let sqlite: AppSqlite;

  if (options.database && options.sqlite) {
    db = options.database;
    sqlite = options.sqlite;
  } else {
    const connection = initializeDatabase(options.databasePath);
    db = connection.db;
    sqlite = connection.sqlite;
  }

  if (options.seed) {
    seedDemo(db);
  }

  const availablePlugins: InfraPlugin[] = loadPlugins();
  const registry = options.registry ?? createRegistry(availablePlugins);

  const ctx: AppContext = {
    db,
    sqlite,
    registry,
    artifactDir: options.artifactDir ?? `${process.cwd()}/data/artifacts`,
    webOrigin: options.webOrigin ?? process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    startedAt: Date.now(),
  };

  const router = new Router();
  registerMetaRoutes(router, ctx);
  registerProjectRoutes(router, ctx);
  registerInstanceRoutes(router, ctx);
  registerSystemInfoRoutes(router, ctx);
  registerAuditRoutes(router, ctx);
  registerBackupRoutes(router, ctx);
  registerDiscoveryRoutes(router, ctx);

  return {
    ctx,
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === 'OPTIONS') {
        return withCors(new Response(null, { status: 204 }), ctx.webOrigin, request);
      }
      const match = router.match(request.method, url.pathname);
      try {
        const response = match
          ? await match.handler(request, match.params, url)
          : notFound(`No route for ${request.method} ${url.pathname}`);
        return withCors(response, ctx.webOrigin, request);
      } catch (error) {
        return withCors(errorResponse(error), ctx.webOrigin, request);
      }
    },
    close() {
      sqlite.close();
    },
  };
}

function registerMetaRoutes(router: Router, ctx: AppContext) {
  router.get('/api/health', () => {
    const database = (() => {
      try {
        ctx.sqlite.query('SELECT 1 AS ok').get();
        return 'ok';
      } catch {
        return 'unavailable';
      }
    })();
    return json({
      status: database === 'ok' ? 'ok' : 'degraded',
      version: '0.1.0',
      uptimeMs: Date.now() - ctx.startedAt,
      database,
      plugins: ctx.registry.list().length,
      components: ctx.registry.components().length,
    });
  });

  router.get('/api/plugins', () => {
    const rows = ctx.db.select().from(pluginsTable).all();
    const enabled = new Map(rows.map((row) => [row.id, row.enabled]));
    return json({
      plugins: ctx.registry.list().map((listing) => ({
        ...listing,
        enabled: enabled.get(listing.manifest.id) ?? true,
        source: 'builtin',
      })),
    });
  });

  router.get('/api/audit-rules', () => {
    const rules = ctx.registry
      .plugins_()
      .flatMap((plugin) =>
        (plugin.auditRules ?? []).map((rule) => ({
          ...rule,
          evaluate: undefined,
          pluginId: plugin.manifest.id,
        })),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    return json({ rules });
  });

  router.patch('/api/plugins/:id', async (request, params) => {
    const id = params.id!;
    const plugin = ctx.registry.get(id);
    if (!plugin) return notFound(`Unknown plugin "${id}"`);
    const body = (await request.json()) as { enabled?: boolean };
    if (typeof body.enabled !== 'boolean') {
      return json({ error: { code: 'validation.invalid', message: '`enabled` must be a boolean.' } }, { status: 400 });
    }
    const existing = ctx.db.select().from(pluginsTable).where(eq(pluginsTable.id, id)).get();
    if (existing) {
      ctx.db
        .update(pluginsTable)
        .set({ enabled: body.enabled, updatedAt: new Date() })
        .where(eq(pluginsTable.id, id))
        .run();
    } else {
      ctx.db
        .insert(pluginsTable)
        .values({ id, enabled: body.enabled, updatedAt: new Date() })
        .run();
    }
    return json({ id, enabled: body.enabled, requiresRestart: true });
  });
}
