import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getDb, type Db } from "@/server/db/client";
import { getEnv } from "@/server/env";
import { apiError, clientKey, type AppEnv } from "@/server/middleware";
import { budgets, type Budget } from "@/server/rate-limit/budgets";
import { rateLimit as postgresRateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { contactClientKey } from "../lib/client-key";
import { CONTACT_MAX_BODY_BYTES } from "../lib/form";
import {
  hashClientKey,
  signContactToken,
  verifyContactToken,
  type ContactCrypto,
} from "../lib/contact-crypto";
import type { ContactSettings } from "../schemas/contact-settings";
import { HONEYPOT_FIELD, contactSubmissionSchema, type MessageInput } from "../schemas/messages";
import type { ValidationFailed } from "../server/errors";
import { createMessage as storeMessage } from "../server/inbox";
import { readContactSettings } from "../server/settings";
import { requireSiteOrigin } from "../server/site-origin";
import { messagesErrorHandler } from "./route-errors";

/** A submission body is at most 8 KB (413 `payload_too_large`, checked before it is parsed; MSG-021). */
export { CONTACT_MAX_BODY_BYTES };

/**
 * Collaborators of the public contact routes and the admin messages routes (tests bind them to fakes or to the test
 * database). Every default reads the deployment's own values: the database, the clock, `NEXT_PUBLIC_SITE_URL` and the
 * keys derived from `BETTER_AUTH_SECRET`.
 */
export type MessagesDeps = {
  db?: () => Db;
  now?: () => Date;
  /** The site URL whose origin may post the form (default `NEXT_PUBLIC_SITE_URL`). */
  siteUrl?: () => string;
  /** Token signing and the client-key HMAC (default: keys derived once per process from `BETTER_AUTH_SECRET`). */
  crypto?: Pick<ContactCrypto, "signContactToken" | "verifyContactToken" | "hashClientKey">;
  /** The two switches the endpoint obeys (default: the uncached settings row, so a switch applies at once). */
  readSettings?: () => Promise<Pick<ContactSettings, "formEnabled" | "spamProtection">>;
  /** One hit of a named budget (default: the Postgres limiter, PLT-009). */
  rateLimit?: (name: string, key: string, budget: Budget) => Promise<RateLimitResult>;
  /** Stores a checked submission (default: `createMessage`, with the 10-minute duplicate guard). */
  createMessage?: (
    input: MessageInput,
  ) => Promise<{ ok: true; stored: boolean } | ValidationFailed>;
};

const defaultCrypto = { signContactToken, verifyContactToken, hashClientKey };

const noStore: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

/** Only `application/json` (with or without parameters) is read (415 `unsupported_media_type`, MSG-021). */
const requireJson: MiddlewareHandler<AppEnv> = async (c, next) => {
  const type = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    return apiError(c, 415, "unsupported_media_type", "Send the message as JSON.");
  }
  await next();
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: CONTACT_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The message is too large."),
});

/**
 * True when the honeypot field (`HONEYPOT_FIELD`) holds anything (MSG-023). It is read from the raw JSON before any schema
 * cap, so a long or non-string value is a filled honeypot too, never a validation error.
 */
function honeypotFilled(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const value = (raw as Record<string, unknown>)[HONEYPOT_FIELD];
  if (value === undefined || value === null) return false;
  return typeof value === "string" ? value.length > 0 : true;
}

const VERIFICATION_FAILED = "Couldn't send your message. Please try again.";

/**
 * `GET /api/contact/token` (MSG-020) and `POST /api/contact` (MSG-021..MSG-026). The POST runs its checks in the
 * specified order: origin, content type, size, the per-client rate limit, JSON parse, honeypot, form closed, schema,
 * timing token, the site-wide rate limit, duplicate guard, insert. Success is exactly 201 `{ ok: true }` (also for a filled honeypot and a
 * duplicate); refusals use the generic error shape and never echo the input, an id or a count (MSG-026, MSG-091).
 */
export function publicContactRoutes(deps: MessagesDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const now = () => (deps.now ?? (() => new Date()))();
  const siteUrl = deps.siteUrl ?? (() => getEnv().NEXT_PUBLIC_SITE_URL);
  const keys = deps.crypto ?? defaultCrypto;
  const readSettings = deps.readSettings ?? (() => readContactSettings({ db: resolveDb() }));
  const hit =
    deps.rateLimit ??
    ((name: string, key: string, budget: Budget) =>
      postgresRateLimit(name, key, budget, { db: resolveDb(), now }));
  const store =
    deps.createMessage ?? ((input: MessageInput) => storeMessage(input, { db: resolveDb(), now }));

  return new Hono<AppEnv>()
    .use("*", noStore)
    .get("/token", (c) => c.json({ token: keys.signContactToken(now().getTime()) }))
    .post("/", requireSiteOrigin(siteUrl), requireJson, limitBody, async (c) => {
      // The per-client budget is spent before anything is parsed, so invalid and spam attempts count too (MSG-022).
      // Its key is an HMAC of the address, an IPv6 address by its /64 (MSG-012).
      const client = await hit(
        "contact",
        keys.hashClientKey(contactClientKey(clientKey(c))),
        budgets.contact,
      );
      if (!client.ok) {
        c.header("Retry-After", String(client.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Too many messages. Please try again later.");
      }

      let raw: unknown;
      try {
        raw = JSON.parse(await c.req.text());
      } catch {
        return apiError(c, 400, "invalid_json", "The request could not be read.");
      }

      // A filled honeypot answers like a success and stores nothing (MSG-023). It costs about what a real
      // submission costs (MSG-091): the settings read, the schema and the token check run too; the nonce and the
      // site-wide budget are not spent.
      if (honeypotFilled(raw)) {
        const settings = await readSettings();
        const parsed = contactSubmissionSchema.safeParse(raw);
        if (settings.spamProtection) {
          keys.verifyContactToken(
            parsed.success ? parsed.data.token : (raw as { token?: unknown }).token,
            now().getTime(),
          );
        }
        return c.json({ ok: true }, 201);
      }

      const settings = await readSettings();
      if (!settings.formEnabled) {
        return apiError(c, 409, "form_closed", "The form is closed right now.");
      }

      const parsed = contactSubmissionSchema.safeParse(raw);
      if (!parsed.success) {
        // Field paths and the drawn messages only; Zod never echoes the submitted values (MSG-004, MSG-026).
        return apiError(c, 400, "validation_failed", "Validation failed", {
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.map(String),
            message: issue.path[0] === "token" ? "Invalid value" : issue.message,
          })),
        });
      }
      const { name, email, body, source, token } = parsed.data;
      const input: MessageInput = { name, email, body, source };

      if (settings.spamProtection) {
        const checked = keys.verifyContactToken(token, now().getTime());
        if (!checked.ok) return apiError(c, 400, "verification_failed", VERIFICATION_FAILED);
        // Single use: the nonce is spent once for the token's whole life (MSG-024).
        const spent = await hit("contactNonce", checked.nonce, budgets.contactNonce);
        if (!spent.ok) return apiError(c, 400, "verification_failed", VERIFICATION_FAILED);
      }

      // The site-wide budget counts only submissions that passed the honeypot and the token, so a bot without a
      // token cannot close the form for everyone (MSG-022, OD-246). Its refusal has its own code and copy.
      const site = await hit("contactGlobal", "site", budgets.contactGlobal);
      if (!site.ok) {
        c.header("Retry-After", String(site.retryAfterSeconds));
        return apiError(
          c,
          429,
          "site_busy",
          "The form is getting a lot of messages right now. Please try again later.",
        );
      }

      // A duplicate within 10 minutes stores nothing and answers the same success (MSG-003, MSG-026).
      const result = await store(input);
      if (!result.ok) {
        return apiError(c, 400, "validation_failed", "Validation failed", {
          issues: result.issues.map((issue) => ({
            path: issue.path.map(String),
            message: issue.message,
          })),
        });
      }
      return c.json({ ok: true }, 201);
    })
    .onError(messagesErrorHandler);
}
