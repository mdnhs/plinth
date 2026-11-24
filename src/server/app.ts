import { Hono } from "hono";
import { checkDb } from "./db/health";

/** Every `/api/*` route lives here (mounted by the Next.js route handler). */
export function createApp() {
  return new Hono({ strict: false })
    .basePath("/api")
    .get("/health", async (c) => {
      const up = await checkDb();
      return c.json(
        up ? { status: "ok", db: "up" } : { status: "degraded", db: "down" },
        up ? 200 : 503,
      );
    })
    .notFound((c) => c.json({ error: "not_found" }, 404))
    .onError((error, c) => {
      console.error("api error", error);
      return c.json({ error: "internal" }, 500);
    });
}

export const app = createApp();
export type AppType = typeof app;
