import { describe, expect, test } from 'bun:test';
import { ApiClient, ApiError } from '../src/index';

describe('api client', () => {
  test('builds requests and parses JSON', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const client = new ApiClient({
      baseUrl: 'http://api.test/',
      fetchImpl: (async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as unknown as typeof fetch,
    });

    const result = await client.post<{ ok: boolean }>('/projects', { name: 'Test' });
    expect(result.ok).toBe(true);
    expect(calls[0]?.url).toBe('http://api.test/api/projects');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(calls[0]?.init?.body).toBe('{"name":"Test"}');
    expect((calls[0]?.init?.headers as Record<string, string>)['content-type']).toBe('application/json');
  });

  test('maps error envelopes to ApiError', async () => {
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ error: { code: 'not_found', message: 'Missing' } }), {
          status: 404,
        })) as unknown as typeof fetch,
    });
    await expect(client.get('/nope')).rejects.toBeInstanceOf(ApiError);
    try {
      await client.get('/nope');
    } catch (error) {
      expect((error as ApiError).status).toBe(404);
      expect((error as ApiError).code).toBe('not_found');
    }
  });

  test('handles 204 responses', async () => {
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      fetchImpl: (async () => new Response(null, { status: 204 })) as unknown as typeof fetch,
    });
    expect(await client.delete('/projects/1')).toBeUndefined();
  });

  test('exposes realtime URLs', () => {
    const client = new ApiClient({ baseUrl: 'http://localhost:3001' });
    expect(client.streamUrl('/instances/1/health/stream')).toBe('http://localhost:3001/api/instances/1/health/stream');
  });
});
