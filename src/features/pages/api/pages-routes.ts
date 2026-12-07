import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import {
  getStorage,
  InvalidMediaError,
  isUploadKeyReferencedAnywhere,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import { apiError, errorHandler, validate, type AppEnv } from "@/server/middleware";
import type { RateLimitResult } from "@/server/rate-limit/postgres";
import { limitMediaProcess } from "@/server/rate-limit/upload";
import {
  footerSaveInputSchema,
  isContentPageKey,
  isPageKey,
  pageIndexedInputSchema,
  pageSaveInputSchema,
  pagesMediaProcessInputSchema,
  type ContentPageKey,
  type FooterView,
  type PageKey,
  type PublicPage,
} from "../schemas/pages";
import type { PagesFailure } from "../server/errors";
import { processPagesMedia } from "../server/media";
import { toPagePayload } from "../server/public-view";
import {
  getFooter,
  getPublicPage,
  readAdminPage,
  readAdminPages,
  saveFooter,
  savePage,
  setPageIndexed,
} from "../server/service";

/** The public answers may sit on a CDN for a minute, then be served stale while they refresh (PGS-021). */
export const PUBLIC_PAGES_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * Every admin pages body is capped at 256 KB (413 `payload_too_large`, PGS-020): a rich text body within its RTE caps
 * fits. Without a Content-Length the body is counted while it streams.
 */
export const PAGES_MAX_BODY_BYTES = 256 * 1024;

export type PagesDeps = {
  db?: () => Db;
  /** Public page read (default: the cached `getPublicPage`, public pages only, PGS-008). */
  getPublic?: (key: ContentPageKey) => Promise<PublicPage | null>;
  /** Public footer read (default: the cached `getFooter`). */
  getFooter?: () => Promise<FooterView>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or a save). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter, as the other slices). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: PAGES_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const NOT_FOUND = "Page not found";

/** Any key but the four pages is a 404 that never reaches the database (PGS-020). */
const knownKey: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isPageKey(c.req.param("key"))) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/** The "In Google" switch exists for About, Privacy and Terms only (PGS-101). */
const contentKey: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isContentPageKey(c.req.param("key"))) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

type Issue = { path: (string | number)[]; message: string };
const issuesOf = (issues: Issue[]) =>
  issues.map((issue) => ({ path: issue.path.map(String), message: issue.message }));

/** The HTTP answer of a write that changed nothing (PGS-004..PGS-006, PGS-020). */
function failure(c: Context<AppEnv>, result: PagesFailure) {
  switch (result.code) {
    case "not_found":
      return apiError(c, 404, "not_found", NOT_FOUND);
    case "version_conflict":
      return apiError(
        c,
        409,
        "version_conflict",
        "This was changed elsewhere. Reload and try again.",
      );
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: issuesOf(result.issues),
      });
  }
}

/** Maps thrown errors: an invalid upload is 400 `invalid_media` (PGS-007); the rest go to the shared handler. */
function pagesErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  // Unconfigured storage (409) and failed revalidations (500) are mapped by the shared handler.
  return errorHandler(error, c);
}

/** Any JSON object; the page's own schema (it depends on the key) validates it in the handler. */
const jsonObject = z.record(z.string(), z.unknown());

/**
 * `GET /api/pages/:key` (PGS-021): the public page (About, Privacy, Terms) as the allow-listed payload,
 * CDN-cacheable; a page that is not public (PGS-008) or any other key is a 404 that is not cached.
 */
export function publicPagesRoutes(deps: PagesDeps = {}) {
  const readOne = deps.getPublic ?? getPublicPage;
  return new Hono<AppEnv>().get("/:key", async (c) => {
    const key = c.req.param("key");
    // An unknown key never reaches the (cached) read, so it cannot fill the cache either.
    const page = isContentPageKey(key) ? await readOne(key) : null;
    if (!page) {
      c.header("Cache-Control", "no-store");
      return apiError(c, 404, "not_found", NOT_FOUND);
    }
    c.header("Cache-Control", PUBLIC_PAGES_CACHE_CONTROL);
    return c.json(toPagePayload(page));
  });
}

/** `GET /api/footer` (PGS-021): the footer view of PGS-002 as an allow-list, CDN-cacheable. */
export function publicFooterRoutes(deps: PagesDeps = {}) {
  const read = deps.getFooter ?? getFooter;
  return new Hono<AppEnv>().get("/", async (c) => {
    const footer = await read();
    const link = (l: { id: string; label: string; href: string }) => ({
      id: l.id,
      label: l.label,
      href: l.href,
    });
    c.header("Cache-Control", PUBLIC_PAGES_CACHE_CONTROL);
    return c.json({
      wordmark: [...footer.wordmark],
      links: footer.links.map(link),
      copyright: footer.copyright,
      legal: footer.legal.map(link),
    } satisfies FooterView);
  });
}

/**
 * `/api/admin/pages` (PGS-020, PGS-023): every route is guarded by `requireOwner` (a finished second factor;
 * origin-checked on writes), every body is Zod-validated under the 256 KB cap, every write is version-checked. The
 * order is the siblings' one: owner, key check, body cap, validation.
 */
export function adminPagesRoutes(resolveAuth: () => Auth, deps: PagesDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Saves that drop a body image remove the objects nothing references any more (PGS-007).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);
  const key = (c: Context<AppEnv>) => c.req.param("key") as PageKey;

  return (
    new Hono<AppEnv>()
      .get("/", owner, async (c) => c.json(await readAdminPages(service())))
      // `/footer` and `/media/process` are registered before `/:key`.
      .put("/footer", owner, limitBody, validate("json", footerSaveInputSchema), async (c) => {
        const { version, ...footer } = c.req.valid("json");
        const result = await saveFooter(footer, version, service());
        if (!result.ok) return failure(c, result);
        return c.json({ footer: result.footer });
      })
      .post(
        "/media/process",
        owner,
        limitBody,
        validate("json", pagesMediaProcessInputSchema),
        async (c) => {
          const ownerId = c.get("owner")?.id;
          if (!ownerId) throw new Error("requireOwner did not set the owner");
          // Resolve the driver first: unconfigured storage (409) does not use up the budget.
          const storage = await resolveStorage();
          const limited = await limitProcess(ownerId);
          if (!limited.ok) {
            c.header("Retry-After", String(limited.retryAfterSeconds));
            return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
          }
          return c.json(await processPagesMedia(c.req.valid("json"), { storage, isReferenced }));
        },
      )
      .get("/:key", owner, knownKey, async (c) =>
        c.json({ page: await readAdminPage(key(c), service()) }),
      )
      .put("/:key", owner, knownKey, limitBody, validate("json", jsonObject), async (c) => {
        const parsed = pageSaveInputSchema(key(c)).safeParse(c.req.valid("json"));
        if (!parsed.success) {
          return failure(c, {
            ok: false,
            code: "validation_failed",
            issues: parsed.error.issues.map((i) => ({
              path: i.path.map((p) => (typeof p === "number" ? p : String(p))),
              message: i.message,
            })),
          });
        }
        const { version, ...page } = parsed.data;
        const result = await savePage(key(c), page, version, withMedia());
        if (!result.ok) return failure(c, result);
        return c.json({ page: result.page });
      })
      .put(
        "/:key/indexed",
        owner,
        contentKey,
        limitBody,
        validate("json", pageIndexedInputSchema),
        async (c) => {
          const { indexed, version } = c.req.valid("json");
          const result = await setPageIndexed(
            key(c) as ContentPageKey,
            indexed,
            version,
            service(),
          );
          if (!result.ok) return failure(c, result);
          return c.json({ page: result.page });
        },
      )
      .onError(pagesErrors)
  );
}
