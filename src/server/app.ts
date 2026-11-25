import { Hono } from "hono";
import { adminMe, authRoutes, getAuth, requireOwner, type Auth } from "@/features/auth";
import {
  adminSettingsRoutes,
  publicSettingsRoutes,
  type SettingsDeps,
} from "@/features/site-settings";
import { adminStorageRoutes, type StorageDeps } from "@/features/storage";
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
  /** Site settings collaborators (database, key source, public read); tests bind them to the test database. */
  settings?: SettingsDeps;
  /** Storage collaborators (driver, rate limit); tests pass fakes. */
  storage?: StorageDeps;
};

/** Every `/api/*` route lives here (mounted by the Next.js route handler). */
export function createApp({ auth = getAuth, settings = {}, storage = {} }: AppDeps = {}) {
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
      .route("/settings/public", publicSettingsRoutes(settings))
      // Every /api/admin/* route takes requireOwner (AUTH-007; checked by the route-table test).
      .route("/admin/me", adminMe(auth))
      .route("/admin/settings", adminSettingsRoutes(auth, settings))
      .route("/admin/storage", adminStorageRoutes(auth, storage))
      .notFound(notFoundHandler)
      .onError(errorHandler)
  );
}

export const app = createApp();
export type AppType = typeof app;
export { requireOwner };
