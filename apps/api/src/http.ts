export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(init.headers ?? {}),
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }
  const message = error instanceof Error ? error.message : 'Unexpected error';
  console.error('[api] unhandled error:', error);
  return json(
    { error: { code: 'internal.error', message } },
    { status: 500 },
  );
}

export function notFound(message = 'Not found'): Response {
  return json({ error: { code: 'not_found', message } }, { status: 404 });
}

export function corsHeaders(origin: string, request: Request): Record<string, string> {
  const requestOrigin = request.headers.get('origin');
  const allowed = requestOrigin === origin || requestOrigin === 'http://localhost:4173';
  return {
    'access-control-allow-origin': allowed ? (requestOrigin ?? origin) : origin,
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

export function withCors(response: Response, origin: string, request: Request): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders(origin, request))) {
    headers.set(key, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function sseStream(
  setup: (send: (event: string, data: unknown) => void) => () => void,
  signal?: AbortSignal,
): Response {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode(': heartbeat\n\n'));
      }, 15_000);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      const stop = setup(send);
      const originalCleanup = cleanup;
      cleanup = () => {
        signal?.removeEventListener('abort', abort);
        stop();
        originalCleanup?.();
      };
      const abort = () => cleanup?.();
      if (signal) {
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
      }
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}
