import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { requireOwner, type Auth } from "@/features/auth";
import { getDb } from "@/server/db/client";
import { apiError, validate, type AppEnv } from "@/server/middleware";
import { inboxQuerySchema, messagePatchSchema, messageVersionSchema } from "../schemas/messages";
import type { MessagesFailure } from "../server/errors";
import {
  deleteMessage,
  isUuid,
  markAllRead,
  readInbox,
  readMessage,
  restoreMessage,
  updateMessage,
} from "../server/inbox";
import type { MessagesDeps } from "./contact-routes";
import { messagesErrorHandler } from "./route-errors";

/** Every admin messages and contact settings body is capped at 16 KB (413 `payload_too_large`, MSG-030). */
export const ADMIN_MESSAGES_MAX_BODY_BYTES = 16 * 1024;

/** Every admin messages answer, refusals included (MSG-030): never stored by a browser or a shared cache. */
export const ADMIN_CACHE_CONTROL = "private, no-store";

/** The admin API prefixes whose every answer carries `ADMIN_CACHE_CONTROL` (mounted in `src/server/app.ts`). */
export const MESSAGES_ADMIN_PREFIXES = ["/api/admin/messages", "/api/admin/contact-settings"];

/**
 * Sets `Cache-Control: private, no-store` on every answer under the messages admin prefixes, the owner guard's 401
 * and 403 included (MSG-030). Mounted on the whole API before the routes (not under `/api/admin`, so the route-table
 * check does not see an unguarded admin handler).
 */
export function messagesAdminNoStore(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    const path = c.req.path;
    if (
      MESSAGES_ADMIN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
    ) {
      c.res.headers.set("Cache-Control", ADMIN_CACHE_CONTROL);
    }
  };
}

export const limitAdminBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: ADMIN_MESSAGES_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const NOT_FOUND = "Message not found";

/** A non-uuid id is a 404 that never reaches the database (MSG-030). */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isUuid(c.req.param("id") ?? "")) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/**
 * The HTTP answer of a write that changed nothing. A restore after the 10-minute window answers exactly what an
 * unknown id answers (MSG-007, MSG-091): the same status, code and message.
 */
export function messagesFailure(c: Context<AppEnv>, result: MessagesFailure, notFound = NOT_FOUND) {
  switch (result.code) {
    case "not_found":
    case "restore_expired":
      return apiError(c, 404, "not_found", notFound);
    case "version_conflict":
      return apiError(
        c,
        409,
        "version_conflict",
        "This was changed elsewhere. Reload and try again.",
      );
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: result.issues.map((issue) => ({
          path: issue.path.map(String),
          message: issue.message,
        })),
      });
  }
}

/**
 * `/api/admin/messages` (MSG-030): the inbox page (`status`, `q`, `cursor`), one message (never marked read by a
 * GET), the read/status/topic write and the delete (both version-checked), the restore within 10 minutes and
 * "Mark all as read" (answers the new `{ id, version }` of each changed message). Owner with a second factor
 * (`requireOwner`, origin-checked on writes), bodies Zod-validated under the 16 KB cap. Message fields are plain
 * strings in JSON; no route accepts or answers HTML (MSG-031).
 */
export function adminMessageRoutes(resolveAuth: () => Auth, deps: MessagesDeps = {}) {
  const service = () => ({ db: deps.db?.() ?? getDb(), now: deps.now });
  const owner = requireOwner(resolveAuth);
  const id = (c: Context<AppEnv>) => c.req.param("id")!;

  return (
    new Hono<AppEnv>()
      .get("/", owner, validate("query", inboxQuerySchema), async (c) => {
        const result = await readInbox(c.req.valid("query"), service());
        if (!result.ok) return messagesFailure(c, result);
        return c.json(result.page);
      })
      // Registered before `/:id`.
      .post("/read-all", owner, limitAdminBody, async (c) => {
        const { count, updated } = await markAllRead(service());
        return c.json({ count, updated });
      })
      .get("/:id", owner, knownIdShape, async (c) => {
        const result = await readMessage(id(c), service());
        if (!result.ok) return messagesFailure(c, result);
        return c.json({ message: result.message });
      })
      .patch(
        "/:id",
        owner,
        knownIdShape,
        limitAdminBody,
        validate("json", messagePatchSchema),
        async (c) => {
          const { version, ...patch } = c.req.valid("json");
          const result = await updateMessage(id(c), patch, version, service());
          if (!result.ok) return messagesFailure(c, result);
          return c.json({ message: result.message });
        },
      )
      .delete(
        "/:id",
        owner,
        knownIdShape,
        limitAdminBody,
        validate("json", messageVersionSchema),
        async (c) => {
          const result = await deleteMessage(id(c), c.req.valid("json").version, service());
          if (!result.ok) return messagesFailure(c, result);
          return c.json({ ok: true });
        },
      )
      .post("/:id/restore", owner, knownIdShape, limitAdminBody, async (c) => {
        const result = await restoreMessage(id(c), service());
        if (!result.ok) return messagesFailure(c, result);
        return c.json({ message: result.message });
      })
      .onError(messagesErrorHandler)
  );
}
