import { Hono } from "hono";
import { authRoutes, getAuth, requireOwner, type Auth } from "@/features/auth";
import { checkDb } from "./db/health";
import {
  errorHandler,
  memoryRateLimit,
  notFoundHandler,
  requestId,
  type AppEnv,
} from "./middleware";

type AppDeps = {
  /** Better Auth instance resolver; tests pass one bound to the test database. Resolved per request. */
  auth?: () => Auth;
};

/** Every `/api/*` route lives here (mounted by the Next.js route handler). */
export function createApp({ auth = getAuth }: AppDeps = {}) {
  return (
    new Hono<AppEnv>({ strict: false })
      .basePath("/api")
      .use(requestId())
      .use(memoryRateLimit({ exempt: ["/api/health"] }))
      .get("/health", async (c) => {
        const up = await checkDb();
        return c.json(
          up ? { status: "ok", db: "up" } : { status: "degraded", db: "down" },
          up ? 200 : 503,
        );
      })
      .route("/auth", authRoutes(auth))
      // Every /api/admin/* route takes requireOwner (AUTH-007; checked by the route-table test).
      .get("/admin/ping", requireOwner(auth), (c) => c.json({ ok: true }))
      .notFound(notFoundHandler)
      .onError(errorHandler)
  );
}

export const app = createApp();
export type AppType = typeof app;
export { requireOwner };
