import type { Hono } from "hono";
import { COMPOSED_HANDLER } from "hono/utils/constants";
import { isOwnerGuard as isGuard } from "../server/require-owner";

export type AdminRoute = { method: string; path: string; guarded: boolean };

/**
 * `app.route()` wraps a sub-app's handlers when that sub-app has its own onError (or the parent composes them);
 * Hono keeps the original under COMPOSED_HANDLER, so unwrap before checking for the guard.
 */
function unwrap(handler: unknown): unknown {
  let current = handler;
  while (typeof current === "function" && COMPOSED_HANDLER in current) {
    current = (current as unknown as Record<string, unknown>)[COMPOSED_HANDLER];
  }
  return current;
}
const isOwnerGuard = (handler: unknown) => isGuard(unwrap(handler));

const ADMIN_PREFIX = "/api/admin";

const isAdminPath = (path: string) => path === ADMIN_PREFIX || path.startsWith(`${ADMIN_PREFIX}/`);

/** Does a guard registered at `pattern` run for `path`? Exact path or a trailing `/*` prefix. */
function covers(pattern: string, path: string): boolean {
  if (pattern === path) return true;
  if (pattern.endsWith("/*"))
    return path.startsWith(pattern.slice(0, -1)) || path === pattern.slice(0, -2);
  return false;
}

/**
 * Every handler registered under `/api/admin`, in registration order, with whether a requireOwner guard runs
 * before it: one registered earlier for the same path (same method or ALL), or an earlier `/admin/*` middleware.
 * Guards themselves are not listed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any Hono app, whatever its env and schema
export function listAdminRoutes(app: Hono<any, any, any>): AdminRoute[] {
  const routes = app.routes;
  const result: AdminRoute[] = [];
  routes.forEach((route, index) => {
    if (!isAdminPath(route.path) || isOwnerGuard(route.handler)) return;
    const guarded = routes
      .slice(0, index)
      .some(
        (earlier) =>
          isOwnerGuard(earlier.handler) &&
          (earlier.method === route.method || earlier.method === "ALL") &&
          covers(earlier.path, route.path),
      );
    const seen = result.find((r) => r.method === route.method && r.path === route.path);
    if (seen) seen.guarded &&= guarded;
    else result.push({ method: route.method, path: route.path, guarded });
  });
  return result;
}

/** Throws, naming each route, when any `/api/admin/*` route runs without requireOwner. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any Hono app
export function assertAdminRoutesGuarded(app: Hono<any, any, any>): void {
  const open = listAdminRoutes(app).filter((r) => !r.guarded);
  if (open.length > 0) {
    throw new Error(
      `admin routes without requireOwner: ${open.map((r) => `${r.method} ${r.path}`).join(", ")}`,
    );
  }
}
