import { Hono } from "hono";
import { checkDb } from "./db/health";
import {
  errorHandler,
  memoryRateLimit,
  notFoundHandler,
  requestId,
  type AppEnv,
} from "./middleware";

/** Every `/api/*` route lives here (mounted by the Next.js route handler). */
export function createApp() {
  return new Hono<AppEnv>({ strict: false })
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
    .notFound(notFoundHandler)
    .onError(errorHandler);
}

export const app = createApp();
export type AppType = typeof app;
