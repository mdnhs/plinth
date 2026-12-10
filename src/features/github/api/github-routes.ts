import { Hono, type ErrorHandler, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { contactClientKey, hashClientKey, requireSiteOrigin } from "@/features/messages";
import { githubUsername, readSiteSettings, writeSiteSettings } from "@/features/site-settings";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { RevalidateFailedError } from "@/server/cache/commit";
import type { KeySource } from "@/server/crypto/secrets";
import { getDb, type Db } from "@/server/db/client";
import { getEnv } from "@/server/env";
import { VersionConflictError } from "@/server/errors";
import { apiError, clientKey, errorHandler, validate, type AppEnv } from "@/server/middleware";
import { budgets, type Budget } from "@/server/rate-limit/budgets";
import { rateLimit as postgresRateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { deleteSecret, saveSecret } from "@/server/secrets-store";
import { readGithubAdminView } from "../server/admin-view";
import { readGithubHome } from "../server/home";
import { GITHUB_TOKEN_KEY, refreshGithubSnapshot, type RefreshResult } from "../server/refresh";
import {
  deleteGithubSnapshot,
  githubSaveNeedsRefresh,
  githubSnapshotReplaced,
} from "../server/snapshot";

/** An admin GitHub body is at most 8 KB (413 `payload_too_large`, GHB-031). */
export const GITHUB_ADMIN_MAX_BODY_BYTES = 8 * 1024;

/**
 * The GitHub card's save (GHB-031): the username (the site-settings rule, or null to remove it), an optional token
 * (trimmed, 20–255 characters, no whitespace; OD-275) and the settings version it was read at.
 */
export const githubSaveSchema = z.strictObject({
  username: githubUsername.nullable(),
  token: z.string().trim().min(20).max(255).regex(/^\S+$/).optional(),
  version: z.number().int().nonnegative(),
});

/**
 * Collaborators of the GitHub routes; tests bind them to the test database, an injected `fetch` (no test reaches
 * the network) and a clock. Every default is the deployment's own: the database, `globalThis.fetch`, the keys
 * derived from `BETTER_AUTH_SECRET` and `NEXT_PUBLIC_SITE_URL`.
 */
export type GithubDeps = {
  db?: () => Db;
  keySource?: KeySource;
  fetch?: typeof fetch;
  now?: () => Date;
  /** The site URL whose origin may post the public Retry (default `NEXT_PUBLIC_SITE_URL`). */
  siteUrl?: () => string;
  /** HMAC of a client address for the Retry budget (default: the contact key, MSG-012). */
  hashClientKey?: (key: string) => string;
  /** One hit of a named budget (default: the Postgres limiter, PLT-009). */
  rateLimit?: (name: string, key: string, budget: Budget) => Promise<RateLimitResult>;
};

const SAFE_NAME = /^[A-Za-z]{1,40}$/u;

/**
 * The GitHub routes' error handler (GHB-020): client errors and the known platform errors keep the shared mapping;
 * anything else answers 500 `internal` and logs one line with the request id and the error's class name only. The
 * error object is never logged, so no request body (a token included) can reach a log.
 */
const githubErrorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (
    (error instanceof HTTPException && error.status < 500) ||
    error instanceof VersionConflictError ||
    error instanceof RevalidateFailedError
  ) {
    return errorHandler(error, c);
  }
  const name = SAFE_NAME.test(error.name) ? error.name : "Error";
  console.error(`github api error ${c.get("requestId") ?? "-"} ${name}`);
  return apiError(c, 500, "internal", "Internal error");
};

/** Placed after the owner guard (so the route table sees only guarded handlers): every answer is `no-store`. */
const noStore: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.res.headers.set("Cache-Control", "no-store");
};

const limitAdminBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: GITHUB_ADMIN_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

/** The public Retry takes an empty body only (GHB-035). */
const emptyBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: 0,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

function shared(deps: GithubDeps) {
  const db = () => deps.db?.() ?? getDb();
  const refresh = (trigger: "owner" | "cron" | "retry") =>
    refreshGithubSnapshot(
      { trigger },
      { db: db(), keySource: deps.keySource, fetch: deps.fetch, now: deps.now },
    );
  const now = () => (deps.now ?? (() => new Date()))();
  const hit =
    deps.rateLimit ??
    ((name: string, key: string, budget: Budget) =>
      postgresRateLimit(name, key, budget, { db: db(), now }));
  return { db, refresh, hit };
}

/** The save's refresh outcome (GHB-031): only the code and the warnings, never a GitHub text. */
function refreshSummary(result: RefreshResult) {
  return result.ok
    ? { ok: true as const, warnings: result.warnings }
    : { ok: false as const, code: result.code, warnings: [] };
}

/**
 * `/api/admin/github` (GHB-030..GHB-033): the status, the save, the token removal and Test connection. Owner with a
 * second factor (requireOwner, which also checks the `Origin` of every write), `no-store`, bodies capped at 8 KB. The
 * token is write-only: it is validated, encrypted with `saveSecret` and never answered, logged or echoed (GHB-020).
 */
export function adminGithubRoutes(resolveAuth: () => Auth, deps: GithubDeps = {}) {
  const owner = requireOwner(resolveAuth);
  const { db, refresh, hit } = shared(deps);
  const view = (settings?: Parameters<typeof readGithubAdminView>[1]) =>
    readGithubAdminView({ db: db(), keySource: deps.keySource }, settings);

  return new Hono<AppEnv>()
    .get("/", owner, noStore, async (c) => c.json(await view()))
    .put("/", owner, noStore, limitAdminBody, validate("json", githubSaveSchema), async (c) => {
      const { username, token, version } = c.req.valid("json");
      const database = db();
      // The username goes through the settings row with its version (409 on a stale one, nothing written, the token
      // not saved). A replaced or removed username drops the old snapshot in the same transaction (GHB-007). Both
      // tags are revalidated: the public read depends on the username and on the snapshot.
      const { settings, previous } = await commitAndRevalidate(
        [cacheTags.siteSettings, cacheTags.github],
        () =>
          database.transaction(async (tx) => {
            const before = (await readSiteSettings(tx)).github.username;
            const saved = await writeSiteSettings(tx, { github: { username }, version });
            if (githubSnapshotReplaced(before, username)) await deleteGithubSnapshot(tx);
            return { settings: saved, previous: before };
          }),
      );
      if (token !== undefined) {
        await saveSecret(GITHUB_TOKEN_KEY, token, { db: database, keySource: deps.keySource });
      }
      // A changed username or a new token awaits one refresh, then both tags are revalidated before the answer, so
      // the next request to `/` shows it (GHB-006). A save that changes nothing GitHub-related makes no request.
      let summary: ReturnType<typeof refreshSummary> | null = null;
      if (
        githubSaveNeedsRefresh({
          previousUsername: previous,
          nextUsername: username,
          tokenSaved: token !== undefined,
        })
      ) {
        summary = refreshSummary(await refresh("owner"));
        await commitAndRevalidate([cacheTags.github, cacheTags.siteSettings], async () => {});
      }
      return c.json({ ...(await view(settings)), refresh: summary });
    })
    .delete("/token", owner, noStore, async (c) => {
      // The snapshot stays: the last synced data remains public (GHB-007, owner decision 4).
      await commitAndRevalidate([cacheTags.github], () =>
        deleteSecret(GITHUB_TOKEN_KEY, { db: db() }),
      );
      return c.json(await view());
    })
    .post("/test", owner, noStore, async (c) => {
      const spent = await hit("githubTest", c.get("owner")!.id, budgets.githubTest);
      if (!spent.ok) {
        c.header("Retry-After", String(spent.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Too many connection tests. Try again later.");
      }
      // An owner action: the age throttles do not apply, a pending rate-limit reset does (GHB-005).
      const result = await refresh("owner");
      if (result.ok) {
        return c.json({
          ok: true,
          total: result.total,
          fetchedAt: result.fetchedAt.toISOString(),
          warnings: result.warnings,
        });
      }
      return c.json(
        "retryAfter" in result && result.retryAfter !== undefined
          ? { ok: false, code: result.code, retryAfter: result.retryAfter }
          : { ok: false, code: result.code },
      );
    })
    .onError(githubErrorHandler);
}

/**
 * `POST /api/github/refresh` (GHB-035): the public Retry. Same-origin only, an empty body, a `githubRetry` budget per
 * client HMAC key (429 with `Retry-After`), then a refresh throttled to one GitHub request per 10 minutes. It answers
 * the public state name only, never a code or a reason (OD-270).
 */
export function publicGithubRoutes(deps: GithubDeps = {}) {
  const { db, refresh, hit } = shared(deps);
  const siteUrl = deps.siteUrl ?? (() => getEnv().NEXT_PUBLIC_SITE_URL);
  const hash = deps.hashClientKey ?? hashClientKey;

  return new Hono<AppEnv>()
    .post("/refresh", noStore, requireSiteOrigin(siteUrl), emptyBody, async (c) => {
      const spent = await hit(
        "githubRetry",
        hash(contactClientKey(clientKey(c))),
        budgets.githubRetry,
      );
      if (!spent.ok) {
        c.header("Retry-After", String(spent.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Too many retries. Please try again later.");
      }
      await refresh("retry");
      return c.json({ state: (await readGithubHome({ db: db() })).state });
    })
    .onError(githubErrorHandler);
}

/**
 * `GET /api/cron/github-refresh` (GHB-034): the daily Vercel cron. Public and input-free (no query, body or secret is
 * read; OD-264), idempotent and throttled in the service (at most one GitHub request per 20 hours). It answers
 * `{ refreshed }` only, never a code or a reason.
 */
export function cronGithubRoutes(deps: GithubDeps = {}) {
  const { refresh } = shared(deps);
  return new Hono<AppEnv>()
    .get("/", noStore, async (c) => c.json({ refreshed: (await refresh("cron")).ok }))
    .onError(githubErrorHandler);
}
