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
    const body = (await response.json()) as { status: string; database: string; plugins: number };
    expect(body.status).toBe('ok');
    expect(body.database).toBe('ok');
    expect(body.plugins).toBe(1);
    app.close();
  });

  test('lists plugins', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false });
    const response = await request(app, '/api/plugins');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { plugins: { manifest: { id: string }; enabled: boolean }[] };
    expect(body.plugins).toHaveLength(1);
    expect(body.plugins[0]?.manifest.id).toBe('docker-compose');
    expect(body.plugins[0]?.enabled).toBe(true);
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
