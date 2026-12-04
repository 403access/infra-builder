export interface RouteMatch {
  handler: RouteHandler;
  params: Record<string, string>;
}

export type RouteHandler = (
  request: Request,
  params: Record<string, string>,
  url: URL,
) => Response | Promise<Response>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: RouteHandler;
}

/**
 * Tiny dependency-free router. Supports `:param` segments and exact methods.
 */
export class Router {
  private routes: Route[] = [];

  add(method: string, path: string, handler: RouteHandler): this {
    const keys: string[] = [];
    const pattern = new RegExp(
      `^${path
        .split('/')
        .map((segment) => {
          if (segment.startsWith(':')) {
            keys.push(segment.slice(1));
            return '([^/]+)';
          }
          return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        })
        .join('/')}$`,
    );
    this.routes.push({ method: method.toUpperCase(), pattern, keys, handler });
    return this;
  }

  get(path: string, handler: RouteHandler) {
    return this.add('GET', path, handler);
  }
  post(path: string, handler: RouteHandler) {
    return this.add('POST', path, handler);
  }
  put(path: string, handler: RouteHandler) {
    return this.add('PUT', path, handler);
  }
  patch(path: string, handler: RouteHandler) {
    return this.add('PATCH', path, handler);
  }
  delete(path: string, handler: RouteHandler) {
    return this.add('DELETE', path, handler);
  }

  match(method: string, pathname: string): RouteMatch | null {
    for (const route of this.routes) {
      if (route.method !== method.toUpperCase()) continue;
      const match = route.pattern.exec(pathname);
      if (!match) continue;
      const params: Record<string, string> = {};
      route.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(match[index + 1] ?? '');
      });
      return { handler: route.handler, params };
    }
    return null;
  }
}
