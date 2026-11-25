import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createApp } from "@/server/app";
import type { AppEnv } from "@/server/middleware";
import { requireOwner } from "../server/require-owner";
import { assertAdminRoutesGuarded, listAdminRoutes } from "../testing/admin-routes";

// The guard is never invoked here; only its identity in the route table matters.
const neverCalled = () => {
  throw new Error("auth must not be resolved while listing routes");
};

describe("admin route table", () => {
  it("[AUTH-007] every /api/admin/* route of the app is guarded by requireOwner", () => {
    const app = createApp({ auth: neverCalled });
    const routes = listAdminRoutes(app);
    expect(routes).toContainEqual({ method: "GET", path: "/api/admin/ping", guarded: true });
    expect(routes.every((r) => r.guarded)).toBe(true);
    expect(() => assertAdminRoutesGuarded(app)).not.toThrow();
  });

  it("[AUTH-007] the route-table check fails when an admin route lacks requireOwner", () => {
    const app = new Hono<AppEnv>()
      .basePath("/api")
      .get("/admin/guarded", requireOwner(neverCalled), (c) => c.json({}))
      .post("/admin/open", (c) => c.json({}));
    expect(listAdminRoutes(app)).toEqual([
      { method: "GET", path: "/api/admin/guarded", guarded: true },
      { method: "POST", path: "/api/admin/open", guarded: false },
    ]);
    expect(() => assertAdminRoutesGuarded(app)).toThrow(/POST \/api\/admin\/open/);
  });

  it("[AUTH-007] a requireOwner middleware on /admin/* guards every admin route after it", () => {
    const app = new Hono<AppEnv>()
      .basePath("/api")
      .use("/admin/*", requireOwner(neverCalled))
      .get("/admin/a", (c) => c.json({}))
      .delete("/admin/b", (c) => c.json({}));
    expect(listAdminRoutes(app).every((r) => r.guarded)).toBe(true);
  });

  it("[AUTH-007] routes of a mounted sub-app with its own onError (composed handlers) are seen through", () => {
    const admin = new Hono<AppEnv>()
      .get("/guarded", requireOwner(neverCalled), (c) => c.json({}))
      .post("/open", (c) => c.json({}))
      .onError((_error, c) => c.json({}, 500));
    const app = new Hono<AppEnv>().basePath("/api").route("/admin", admin);
    expect(listAdminRoutes(app)).toEqual([
      { method: "GET", path: "/api/admin/guarded", guarded: true },
      { method: "POST", path: "/api/admin/open", guarded: false },
    ]);
  });

  it("[AUTH-007] a route registered before the /admin/* guard is not guarded", () => {
    const app = new Hono<AppEnv>()
      .basePath("/api")
      .get("/admin/early", (c) => c.json({}))
      .use("/admin/*", requireOwner(neverCalled));
    expect(() => assertAdminRoutesGuarded(app)).toThrow(/GET \/api\/admin\/early/);
  });
});
