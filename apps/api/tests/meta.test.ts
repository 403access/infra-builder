import { describe, expect, test } from 'bun:test';
import { createApp } from '../src/app';

function request(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  return app.fetch(new Request(`http://localhost${path}`, init));
}

describe('api meta routes', () => {
  test('reports health', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false });
    const response = await request(app, '/api/health');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; database: string; plugins: number; components: number };
    expect(body.status).toBe('ok');
    expect(body.database).toBe('ok');
    expect(body.plugins).toBe(4);
    expect(body.components).toBe(9);
    app.close();
  });

  test('lists plugins', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false });
    const response = await request(app, '/api/plugins');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { plugins: { manifest: { id: string }; enabled: boolean }[] };
    expect(body.plugins).toHaveLength(4);
    expect(body.plugins.map((plugin) => plugin.manifest.id).sort()).toEqual([
      'audit',
      'backup',
      'docker-compose',
      'system-info',
    ]);
    expect(body.plugins.every((plugin) => plugin.enabled)).toBe(true);
    app.close();
  });

  test('returns a JSON 404 envelope', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false });
    const response = await request(app, '/api/nope');
    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('not_found');
    app.close();
  });

  test('answers CORS preflight', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false });
    const response = await app.fetch(
      new Request('http://localhost/api/health', {
        method: 'OPTIONS',
        headers: { origin: 'http://localhost:5173' },
      }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    app.close();
  });
});
