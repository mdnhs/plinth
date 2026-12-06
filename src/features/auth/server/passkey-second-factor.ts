import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { expireCookie, setSessionCookie } from "better-auth/cookies";
import { and, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/server/db/client";
import { passkey as passkeyTable, twoFactor as twoFactorTable } from "@/server/db/schema";
import { markSessionSecondFactor, readFactorState } from "./factors";
import { parseTransports, WEBAUTHN_CHALLENGE_SECONDS, type RelyingParty } from "./webauthn";

/** Better Auth's two-factor cookie and attempt counter (two-factor plugin, v1.7). */
const TWO_FACTOR_COOKIE = "two_factor";
const ALLOWED_ATTEMPTS = 5;
const LOCKOUT_FAILURES = 10;
const LOCKOUT_MS = 15 * 60 * 1000;

export const PASSKEY_OPTIONS_PATH = "/two-factor/passkey/options";
export const PASSKEY_VERIFY_PATH = "/two-factor/verify-passkey";

const invalidChallenge = () =>
  new APIError("UNAUTHORIZED", {
    message: "Invalid two factor cookie",
    code: "INVALID_TWO_FACTOR_COOKIE",
  });
const passkeyFailed = () =>
  new APIError("UNAUTHORIZED", {
    message: "Passkey verification failed",
    code: "INVALID_PASSKEY",
  });

const verifyBody = z.object({
  response: z
    .object({
      id: z.string().min(1).max(1024),
      rawId: z.string().min(1).max(1024),
      type: z.literal("public-key"),
      response: z.object({
        clientDataJSON: z.string().max(8192),
        authenticatorData: z.string().max(8192),
        signature: z.string().max(8192),
        userHandle: z.string().max(1024).optional(),
      }),
      clientExtensionResults: z.record(z.string(), z.unknown()).default({}),
      authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
    })
    .loose(),
});

type ChallengeRecord = { challenge: string; userId: string };

/**
 * Passkey as the SECOND step after the password (AUTH-045..047, OD-126). Both endpoints work only for the user of
 * a valid pending two-factor challenge (Better Auth's signed `two_factor` cookie, created by a correct password);
 * the WebAuthn challenge is stored server side, bound to that pending challenge and consumed on every verify
 * attempt (single use). User verification is required; origin and rpID come from BETTER_AUTH_URL only. A session
 * is created only after the assertion verified, and the pending challenge is burnt atomically first.
 */
export function passkeySecondFactor({ db, rp }: { db: Db; rp: RelyingParty }) {
  async function readPending(ctx: {
    context: {
      createAuthCookie: (name: string) => { name: string };
      secret: string;
      internalAdapter: {
        findVerificationValue: (
          id: string,
        ) => Promise<{ value: string; expiresAt: Date } | null | undefined>;
      };
    };
    getSignedCookie: (name: string, secret: string) => Promise<string | null | false | undefined>;
  }) {
    const cookie = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE);
    const id = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
    if (!id) throw invalidChallenge();
    const record = await ctx.context.internalAdapter.findVerificationValue(id);
    if (!record || !(new Date(record.expiresAt).getTime() > Date.now())) throw invalidChallenge();
    return { id, userId: record.value, expiresAt: new Date(record.expiresAt) };
  }

  /**
   * The account lock (AUTH-047) as Better Auth's two-factor plugin keeps it: an expired lock is cleared together
   * with its failure count (AUTH-063), guarded by `locked_until <= now` so a lock set meanwhile by a concurrent
   * failure is not wiped.
   */
  async function lockState(userId: string) {
    const [row] = await db
      .select({ id: twoFactorTable.id, lockedUntil: twoFactorTable.lockedUntil })
      .from(twoFactorTable)
      .where(eq(twoFactorTable.userId, userId))
      .limit(1);
    if (row?.lockedUntil && row.lockedUntil.getTime() <= Date.now()) {
      await db
        .update(twoFactorTable)
        .set({ failedVerificationCount: 0, lockedUntil: null })
        .where(and(eq(twoFactorTable.id, row.id), lte(twoFactorTable.lockedUntil, new Date())));
      return { id: row.id, lockedUntil: null };
    }
    return row;
  }

  return {
    id: "passkey-second-factor",
    endpoints: {
      /** Server-only (not on the HTTP allowlist): which factors the code screen offers (AUTH-060). */
      pendingSecondFactorMethods: createAuthEndpoint(
        "/two-factor/pending-methods",
        { method: "GET" },
        async (ctx) => {
          const pending = await readPending(ctx);
          const state = await readFactorState(db, pending.userId);
          return ctx.json({ totp: state.totp, passkey: state.passkeys > 0 });
        },
      ),
      passkeySecondFactorOptions: createAuthEndpoint(
        PASSKEY_OPTIONS_PATH,
        { method: "POST" },
        async (ctx) => {
          const pending = await readPending(ctx);
          const keys = await db
            .select({
              credentialID: passkeyTable.credentialID,
              transports: passkeyTable.transports,
            })
            .from(passkeyTable)
            .where(eq(passkeyTable.userId, pending.userId));
          if (keys.length === 0) {
            throw new APIError("BAD_REQUEST", {
              message: "No passkey is registered",
              code: "PASSKEY_NOT_ENABLED",
            });
          }
          const options = await generateAuthenticationOptions({
            rpID: rp.rpID,
            userVerification: "required",
            timeout: 60_000,
            allowCredentials: keys.map((key) => ({
              id: key.credentialID,
              transports: parseTransports(key.transports),
            })),
          });
          const identifier = `2fa-passkey-${pending.id}`;
          const adapter = ctx.context.internalAdapter;
          await adapter.deleteVerificationByIdentifier(identifier).catch(() => {});
          const expiresAt = new Date(
            Math.min(pending.expiresAt.getTime(), Date.now() + WEBAUTHN_CHALLENGE_SECONDS * 1000),
          );
          await adapter.createVerificationValue({
            identifier,
            value: JSON.stringify({
              challenge: options.challenge,
              userId: pending.userId,
            } satisfies ChallengeRecord),
            expiresAt,
          });
          return ctx.json(options);
        },
      ),
      verifyPasskeySecondFactor: createAuthEndpoint(
        PASSKEY_VERIFY_PATH,
        { method: "POST", body: verifyBody },
        async (ctx) => {
          const pending = await readPending(ctx);
          const adapter = ctx.context.internalAdapter;
          const twoFactorCookie = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE);

          const lock = await lockState(pending.userId);
          if (lock?.lockedUntil && lock.lockedUntil.getTime() > Date.now()) {
            throw new APIError("TOO_MANY_REQUESTS", {
              message: "Account temporarily locked",
              code: "ACCOUNT_TEMPORARILY_LOCKED",
            });
          }

          // Per-challenge attempt counter shared with TOTP and backup codes (Better Auth consumes and re-arms it).
          const counterId = `2fa-attempts-${pending.id}`;
          const counter = await adapter.consumeVerificationValue(counterId).catch(() => null);
          if (!counter) throw invalidChallenge();
          const parsed = Number(counter.value);
          const attempts = Number.isInteger(parsed) && parsed >= 0 ? parsed : ALLOWED_ATTEMPTS;
          if (attempts >= ALLOWED_ATTEMPTS) {
            await adapter.consumeVerificationValue(pending.id).catch(() => null);
            expireCookie(ctx, twoFactorCookie as Parameters<typeof expireCookie>[1]);
            throw new APIError("BAD_REQUEST", {
              message: "Too many attempts. Please request a new code.",
              code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
            });
          }
          const rearm = (n: number) =>
            adapter
              .createVerificationValue({
                identifier: counterId,
                value: `${n}`,
                expiresAt: pending.expiresAt,
              })
              .catch(() => {});

          const fail = async () => {
            await rearm(attempts + 1);
            if (lock) {
              const [updated] = await db
                .update(twoFactorTable)
                .set({
                  failedVerificationCount: sql`coalesce(${twoFactorTable.failedVerificationCount}, 0) + 1`,
                })
                .where(eq(twoFactorTable.id, lock.id))
                .returning({ failed: twoFactorTable.failedVerificationCount });
              if ((updated?.failed ?? 0) >= LOCKOUT_FAILURES) {
                await db
                  .update(twoFactorTable)
                  .set({ lockedUntil: new Date(Date.now() + LOCKOUT_MS) })
                  .where(eq(twoFactorTable.id, lock.id));
              }
            }
            return passkeyFailed();
          };

          // Single-use WebAuthn challenge, bound to this pending sign-in and this user.
          const stored = await adapter
            .consumeVerificationValue(`2fa-passkey-${pending.id}`)
            .catch(() => null);
          let record: ChallengeRecord | null = null;
          try {
            record = stored ? (JSON.parse(stored.value) as ChallengeRecord) : null;
          } catch {
            record = null;
          }
          if (!record || record.userId !== pending.userId) throw await fail();

          const response = ctx.body.response as unknown as AuthenticationResponseJSON;
          const [key] = await db
            .select()
            .from(passkeyTable)
            .where(
              and(
                eq(passkeyTable.credentialID, response.id),
                eq(passkeyTable.userId, pending.userId),
              ),
            )
            .limit(1);
          if (!key) throw await fail();

          let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
          try {
            verification = await verifyAuthenticationResponse({
              response,
              expectedChallenge: record.challenge,
              expectedOrigin: rp.origin,
              expectedRPID: rp.rpID,
              requireUserVerification: true,
              credential: {
                id: key.credentialID,
                publicKey: new Uint8Array(Buffer.from(key.publicKey, "base64")),
                counter: key.counter,
                transports: parseTransports(key.transports),
              },
            });
          } catch {
            throw await fail();
          }
          if (!verification.verified) throw await fail();

          // Burn the pending challenge before issuing a session; only the first racer wins it.
          const consumed = await adapter.consumeVerificationValue(pending.id).catch(() => null);
          if (!consumed || consumed.value !== pending.userId) {
            expireCookie(ctx, twoFactorCookie as Parameters<typeof expireCookie>[1]);
            throw invalidChallenge();
          }
          await db
            .update(passkeyTable)
            .set({ counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() })
            .where(eq(passkeyTable.id, key.id));
          if (lock) {
            await db
              .update(twoFactorTable)
              .set({ failedVerificationCount: 0, lockedUntil: null })
              .where(eq(twoFactorTable.id, lock.id));
          }

          const user = await adapter.findUserById(pending.userId);
          if (!user) throw invalidChallenge();
          const dontRememberMe = await ctx.getSignedCookie(
            ctx.context.authCookies.dontRememberToken.name,
            ctx.context.secret,
          );
          const session = await adapter.createSession(user.id, !!dontRememberMe);
          if (!session) {
            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "failed to create session",
              code: "FAILED_TO_CREATE_SESSION",
            });
          }
          await markSessionSecondFactor(db, session.id, "passkey");
          await setSessionCookie(ctx, { session, user });
          expireCookie(ctx, twoFactorCookie as Parameters<typeof expireCookie>[1]);
          return ctx.json({ status: true });
        },
      ),
    },
    hooks: {
      before: [
        {
          // Only the second step of a sign-in (AUTH-064): without a pending challenge Better Auth falls back to
          // the current session (its enrolment mode), which could activate a started authenticator or mint a new
          // session without the owner routes' password re-entry.
          matcher: (context) =>
            context.path === "/two-factor/verify-totp" ||
            context.path === "/two-factor/verify-backup-code",
          handler: createAuthMiddleware(async (ctx) => {
            await readPending(ctx);
          }),
        },
        {
          // A trusted device would skip the second factor on later sign-ins (AUTH-048).
          matcher: (context) =>
            context.path === "/two-factor/verify-totp" ||
            context.path === "/two-factor/verify-backup-code",
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { trustDevice?: unknown } | undefined;
            if (body && body.trustDevice !== undefined && body.trustDevice !== false) {
              throw new APIError("BAD_REQUEST", {
                message: "Trusted devices are not supported",
                code: "TRUST_DEVICE_NOT_SUPPORTED",
              });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
