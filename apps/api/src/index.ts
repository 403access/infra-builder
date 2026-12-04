import { createApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const hostname = process.env.HOST ?? '127.0.0.1';

const app = createApp({ seed: process.env.SEED !== 'false' });

const server = Bun.serve({
  port,
  hostname,
  fetch: app.fetch,
  error(error) {
    console.error('[api] fatal request error:', error);
    return Response.json({ error: { code: 'internal.error', message: 'Unexpected error' } }, { status: 500 });
  },
});

console.log(`Infra Builder API listening on http://${server.hostname}:${server.port}`);
console.log(`Plugins: ${app.ctx.registry.list().map((plugin) => plugin.manifest.id).join(', ') || 'none'}`);

const shutdown = () => {
  console.log('\nShutting down API...');
  server.stop();
  app.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
