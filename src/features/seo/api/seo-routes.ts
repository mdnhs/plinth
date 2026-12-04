import { Hono } from "hono";
import { requireOwner, type Auth } from "@/features/auth";
import { getDb, type Db } from "@/server/db/client";
import { apiError, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { getSeoDashboardData, runSeoCheck } from "../server/seo-check";

export type SeoDeps = {
  db?: () => Db;
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

/** `/api/admin/seo` (`SEO-024`, `SEO-030`): owner-only SEO dashboard read & audit check. */
export function adminSeoRoutes(resolveAuth: () => Auth, deps: SeoDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const checkLimit =
    deps.rateLimit ??
    ((ownerId: string) =>
      rateLimit("seo-check", ownerId, budgets.seoCheck, { db: resolveDb() }));

  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) =>
      c.json(await getSeoDashboardData(resolveDb())),
    )
    .post("/check", requireOwner(resolveAuth), async (c) => {
      const owner = c.get("owner");
      if (!owner) throw new Error("requireOwner did not set the owner");
      const limited = await checkLimit(owner.id);
      if (!limited.ok) {
        c.header("Retry-After", String(limited.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Too many requests");
      }
      return c.json(await runSeoCheck(resolveDb()));
    });
}

