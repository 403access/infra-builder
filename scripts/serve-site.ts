/**
 * Minimal static server for the combined Pages build in ./site.
 * Usage: bun run preview (PORT=4175)
 */
import { existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..', 'site');
const port = Number(process.env.PORT ?? 4175);

if (!existsSync(root)) {
  console.error('No site build found. Run: BASE_PATH=/infra-builder/ bun run build:site');
  process.exit(1);
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const server = Bun.serve({
  port,
  async fetch(request) {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname);
    // Support both / and /infra-builder/ mounts.
    if (pathname.startsWith('/infra-builder/')) pathname = pathname.slice('/infra-builder'.length);
    const target = normalize(join(root, pathname));
    if (!target.startsWith(root)) return new Response('Forbidden', { status: 403 });

    let file = target;
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
    if (!existsSync(file) && existsSync(join(root, 'index.html'))) file = join(root, 'index.html');

    const body = Bun.file(file);
    return new Response(body, {
      headers: { 'content-type': types[extname(file)] ?? 'application/octet-stream' },
    });
  },
});

console.log(`Serving site on http://localhost:${server.port}/`);
export {};
