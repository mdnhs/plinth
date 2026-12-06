import { randomUUID } from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { and, asc, eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { Db } from "@/server/db/client";
import {
  account,
  passkey as passkeyTable,
  siteSettings,
  twoFactor as twoFactorTable,
} from "@/server/db/schema";
import { apiError, validate, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { authDeps, DEFAULT_ISSUER, type Auth } from "../server/auth";
import {
  decryptSecret,
  hasSecondFactor,
  markSessionSecondFactor,
  newBackupCodes,
  newTotpSecret,
  noBackupCodes,
  readFactorState,
  revokeOtherSessions,
  syncTwoFactorEnabled,
  totpUri,
  verifyTotpCode,
  withFactorLock,
  type DbExecutor,
  type FactorState,
} from "../server/factors";
import { requireOwner } from "../server/require-owner";
import { parseTransports, WEBAUTHN_CHALLENGE_SECONDS } from "../server/webauthn";

export type OwnerSecondFactors = {
  totp: { enabled: boolean };
  passkeys: { id: string; name: string; createdAt: string; lastUsedAt: string | null }[];
  backupCodes: { available: boolean };
  passwordOnly: boolean;
};

/** The owner's second factors without secrets or public keys (AUTH-050); also the settings page's initial data. */
export async function readOwnerSecondFactors(db: Db, ownerId: string): Promise<OwnerSecondFactors> {
  const [state, keys] = await Promise.all([
    readFactorState(db, ownerId),
    db
      .select({
        id: passkeyTable.id,
        name: passkeyTable.name,
        createdAt: passkeyTable.createdAt,
        lastUsedAt: passkeyTable.lastUsedAt,
      })
      .from(passkeyTable)
      .where(eq(passkeyTable.userId, ownerId))
      .orderBy(asc(passkeyTable.createdAt)),
  ]);
  return {
    totp: { enabled: state.totp },
    passkeys: keys.map((k) => ({
      id: k.id,
      name: k.name || "Passkey",
      createdAt: k.createdAt.toISOString(),
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    })),
    backupCodes: { available: state.backupCodes && hasSecondFactor(state) },
    passwordOnly: !hasSecondFactor(state),
  };
}

export type SecurityDeps = {
  /** Owner-keyed limiter for password re-entry and factor changes; tests pass a fake. */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

/** At most this many passkeys per owner. */
export const MAX_PASSKEYS = 10;

const password = z.string().min(1, "Enter your password").max(256);
const passwordBody = z.strictObject({ password });
const activateBody = z.strictObject({
  password,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
const passkeyName = z
  .string()
  .trim()
  .min(1, "Name the passkey")
  .max(60, "Use at most 60 characters");
const addPasskeyBody = z.strictObject({
  password,
  name: passkeyName.optional(),
  response: z
    .object({
      id: z.string().min(1).max(1024),
      rawId: z.string().min(1).max(1024),
      type: z.literal("public-key"),
      response: z
        .object({
          clientDataJSON: z.string().max(16_384),
          attestationObject: z.string().max(65_536),
        })
        .loose(),
      clientExtensionResults: z.record(z.string(), z.unknown()).default({}),
    })
    .loose(),
});
const renameBody = z.strictObject({ name: passkeyName });
const idParam = z.strictObject({ id: z.string().min(1).max(128) });

/** The unique violation of `passkey.credential_id` (a registration of the same credential won the race). */
function isDuplicateCredential(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const { code, constraint, cause } = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (code === "23505" && constraint === "passkey_credential_id_unique") return true;
    current = cause;
  }
  return false;
}

function fieldError(c: Context<AppEnv>, path: string, message: string) {
  return c.json(
    {
      error: {
        code: "validation_failed",
        message: "Validation failed",
        requestId: c.get("requestId") ?? null,
        issues: [{ path: [path], message }],
      },
    },
    400,
  );
}

/**
 * `/api/admin/security` (AUTH-050..056): the owner's second factors. Adding or removing a factor needs the
 * current password, is rate limited per owner, keeps only the current session (marked `enrolment`, it just proved
 * the factor) and keeps `twoFactorEnabled` in step. The authenticator app may be removed at any time, even when
 * that leaves password-only sign-in (OD-127); backup codes exist only while a factor exists.
 */
export function adminSecurityRoutes(resolveAuth: () => Auth, deps: SecurityDeps = {}) {
  const limit = (auth: Auth, ownerId: string) =>
    deps.rateLimit?.(ownerId) ??
    rateLimit("security", ownerId, budgets.security, { db: authDeps(auth).db });

  /** Rate limit, then the password; returns a Response to send on failure. */
  async function gate(c: Context<AppEnv>, auth: Auth, ownerId: string, pw: string) {
    const limited = await limit(auth, ownerId);
    if (!limited.ok) {
      c.header("Retry-After", String(limited.retryAfterSeconds));
      return apiError(c, 429, "rate_limited", "Too many attempts. Try again later.");
    }
    const { db } = authDeps(auth);
    const [credential] = await db
      .select({ password: account.password })
      .from(account)
      .where(and(eq(account.userId, ownerId), eq(account.providerId, "credential")))
      .limit(1);
    const context = await auth.$context;
    const ok =
      Boolean(credential?.password) &&
      (await context.password.verify({ hash: credential!.password!, password: pw }));
    return ok ? null : fieldError(c, "password", "Password is incorrect");
  }

  /** After a factor change: flag in step, this session marked, every other session signed out. */
  async function afterChange(
    db: DbExecutor,
    ownerId: string,
    sessionId: string,
  ): Promise<FactorState> {
    const state = await syncTwoFactorEnabled(db, ownerId);
    if (hasSecondFactor(state)) await markSessionSecondFactor(db, sessionId, "enrolment");
    await revokeOtherSessions(db, ownerId, sessionId);
    return state;
  }

  async function issuerFor(db: Db): Promise<string> {
    const [row] = await db.select({ title: siteSettings.title }).from(siteSettings).limit(1);
    return row?.title?.trim() || DEFAULT_ISSUER;
  }

  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) => {
      const owner = c.get("owner")!;
      return c.json(await readOwnerSecondFactors(authDeps(resolveAuth()).db, owner.id));
    })
    .post("/totp/start", requireOwner(resolveAuth), validate("json", passwordBody), async (c) => {
      const owner = c.get("owner")!;
      const auth = resolveAuth();
      const failed = await gate(c, auth, owner.id, c.req.valid("json").password);
      if (failed) return failed;
      const { db } = authDeps(auth);
      const key = (await auth.$context).secretConfig;
      const { secret, stored } = await newTotpSecret(key);
      const emptyCodes = await noBackupCodes(key);
      const started = await withFactorLock(db, owner.id, async (tx) => {
        const state = await readFactorState(tx, owner.id);
        if (state.totp) return false;
        // Unverified until a correct code (it does not count, and Better Auth refuses it at sign-in). Existing
        // backup codes of a passkey-only account stay.
        const updated = await tx
          .update(twoFactorTable)
          .set({ secret: stored, verified: false })
          .where(eq(twoFactorTable.userId, owner.id))
          .returning({ id: twoFactorTable.id });
        if (updated.length === 0) {
          await tx.insert(twoFactorTable).values({
            id: randomUUID(),
            userId: owner.id,
            secret: stored,
            // No usable codes until activation issues them.
            backupCodes: emptyCodes,
            verified: false,
          });
        }
        return true;
      });
      if (!started) {
        return apiError(c, 409, "totp_active", "An authenticator app is already set up");
      }
      const { uri, manualKey } = totpUri(secret, await issuerFor(db), owner.email);
      return c.json({ totpURI: uri, manualKey });
    })
    .post(
      "/totp/activate",
      requireOwner(resolveAuth),
      validate("json", activateBody),
      async (c) => {
        const owner = c.get("owner")!;
        const sessionId = c.get("ownerSessionId")!;
        const auth = resolveAuth();
        const body = c.req.valid("json");
        const failed = await gate(c, auth, owner.id, body.password);
        if (failed) return failed;
        const { db } = authDeps(auth);
        const key = (await auth.$context).secretConfig;
        const fresh = await newBackupCodes(key);
        const outcome = await withFactorLock(db, owner.id, async (tx) => {
          const [row] = await tx
            .select()
            .from(twoFactorTable)
            .where(eq(twoFactorTable.userId, owner.id))
            .limit(1);
          if (!row) return { error: "totp_not_started" as const };
          if (row.verified !== false) return { error: "totp_active" as const };
          const secret = await decryptSecret(key, row.secret);
          if (!verifyTotpCode(secret, body.code)) return { error: "code" as const };
          const first = !hasSecondFactor(await readFactorState(tx, owner.id));
          await tx
            .update(twoFactorTable)
            .set(
              first
                ? { verified: true, backupCodes: fresh.stored, failedVerificationCount: 0 }
                : { verified: true },
            )
            .where(eq(twoFactorTable.id, row.id));
          await afterChange(tx, owner.id, sessionId);
          return { backupCodes: first ? fresh.codes : undefined };
        });
        if ("error" in outcome) {
          if (outcome.error === "totp_not_started") {
            return apiError(c, 409, "totp_not_started", "Start the setup again");
          }
          if (outcome.error === "totp_active") {
            return apiError(c, 409, "totp_active", "An authenticator app is already set up");
          }
          return fieldError(c, "code", "That code isn't valid. Check the app and try again.");
        }
        const { backupCodes } = outcome;
        return c.json({ enabled: true, ...(backupCodes ? { backupCodes } : {}) });
      },
    )
    .delete("/totp", requireOwner(resolveAuth), validate("json", passwordBody), async (c) => {
      const owner = c.get("owner")!;
      const sessionId = c.get("ownerSessionId")!;
      const auth = resolveAuth();
      const failed = await gate(c, auth, owner.id, c.req.valid("json").password);
      if (failed) return failed;
      const { db } = authDeps(auth);
      const { stored: replacement } = await newTotpSecret((await auth.$context).secretConfig);
      const after = await withFactorLock(db, owner.id, async (tx) => {
        const state = await readFactorState(tx, owner.id);
        if (!state.totp) return null;
        if (state.passkeys > 0) {
          // Passkeys stay the second factor and keep the backup codes; the old secret never works again.
          await tx
            .update(twoFactorTable)
            .set({ verified: false, secret: replacement })
            .where(eq(twoFactorTable.userId, owner.id));
        } else {
          await tx.delete(twoFactorTable).where(eq(twoFactorTable.userId, owner.id));
        }
        return afterChange(tx, owner.id, sessionId);
      });
      if (!after) return apiError(c, 404, "not_found", "No authenticator app is set up");
      return c.json({ removed: true, passwordOnly: !hasSecondFactor(after) });
    })
    .post(
      "/passkeys/options",
      requireOwner(resolveAuth),
      validate("json", passwordBody),
      async (c) => {
        const owner = c.get("owner")!;
        const sessionId = c.get("ownerSessionId")!;
        const auth = resolveAuth();
        const failed = await gate(c, auth, owner.id, c.req.valid("json").password);
        if (failed) return failed;
        const { db, rp } = authDeps(auth);
        const existing = await db
          .select({ credentialID: passkeyTable.credentialID, transports: passkeyTable.transports })
          .from(passkeyTable)
          .where(eq(passkeyTable.userId, owner.id));
        if (existing.length >= MAX_PASSKEYS) {
          return apiError(c, 409, "passkey_limit", `At most ${MAX_PASSKEYS} passkeys`);
        }
        const options = await generateRegistrationOptions({
          rpName: rp.rpName,
          rpID: rp.rpID,
          userName: owner.email,
          userID: new TextEncoder().encode(owner.id),
          attestationType: "none",
          timeout: 60_000,
          excludeCredentials: existing.map((k) => ({
            id: k.credentialID,
            transports: parseTransports(k.transports),
          })),
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
        });
        const adapter = (await auth.$context).internalAdapter;
        const identifier = `passkey-reg-${sessionId}`;
        await adapter.deleteVerificationByIdentifier(identifier).catch(() => {});
        await adapter.createVerificationValue({
          identifier,
          value: JSON.stringify({ challenge: options.challenge, userId: owner.id }),
          expiresAt: new Date(Date.now() + WEBAUTHN_CHALLENGE_SECONDS * 1000),
        });
        return c.json(options);
      },
    )
    .post("/passkeys", requireOwner(resolveAuth), validate("json", addPasskeyBody), async (c) => {
      const owner = c.get("owner")!;
      const sessionId = c.get("ownerSessionId")!;
      const auth = resolveAuth();
      const body = c.req.valid("json");
      const failed = await gate(c, auth, owner.id, body.password);
      if (failed) return failed;
      const { db, rp } = authDeps(auth);
      const context = await auth.$context;
      // Single use: consumed before it is checked.
      const stored = await context.internalAdapter
        .consumeVerificationValue(`passkey-reg-${sessionId}`)
        .catch(() => null);
      let challenge: { challenge: string; userId: string } | null = null;
      try {
        challenge = stored ? JSON.parse(stored.value) : null;
      } catch {
        challenge = null;
      }
      if (!challenge || challenge.userId !== owner.id) {
        return apiError(c, 400, "passkey_failed", "The passkey could not be verified. Try again.");
      }
      let info: Awaited<ReturnType<typeof verifyRegistrationResponse>>["registrationInfo"];
      try {
        const result = await verifyRegistrationResponse({
          response: body.response as unknown as RegistrationResponseJSON,
          expectedChallenge: challenge.challenge,
          expectedOrigin: rp.origin,
          expectedRPID: rp.rpID,
          requireUserVerification: true,
        });
        info = result.verified ? result.registrationInfo : undefined;
      } catch {
        info = undefined;
      }
      if (!info) {
        return apiError(c, 400, "passkey_failed", "The passkey could not be verified. Try again.");
      }
      const id = randomUUID();
      const name = body.name ?? "Passkey";
      const fresh = await newBackupCodes(context.secretConfig);
      // Holder of the backup codes only: an unverified random secret is never shown and never accepted.
      const { stored: holderSecret } = await newTotpSecret(context.secretConfig);
      let outcome: { limit: true } | { backupCodes: string[] | undefined };
      try {
        // The limit is checked and the row inserted under the per-user lock (AUTH-067); a credential id that
        // already exists (any user) is the unique constraint's 23505, not a check-then-insert race.
        outcome = await withFactorLock(db, owner.id, async (tx) => {
          const before = await readFactorState(tx, owner.id);
          if (before.passkeys >= MAX_PASSKEYS) return { limit: true as const };
          await tx.insert(passkeyTable).values({
            id,
            name,
            userId: owner.id,
            credentialID: info.credential.id,
            publicKey: Buffer.from(info.credential.publicKey).toString("base64"),
            counter: info.credential.counter,
            deviceType: info.credentialDeviceType,
            backedUp: info.credentialBackedUp,
            transports: info.credential.transports?.join(",") ?? null,
            aaguid: info.aaguid ?? null,
          });
          const first = !hasSecondFactor(before);
          if (first) {
            const updated = await tx
              .update(twoFactorTable)
              .set({ backupCodes: fresh.stored })
              .where(eq(twoFactorTable.userId, owner.id))
              .returning({ id: twoFactorTable.id });
            if (updated.length === 0) {
              await tx.insert(twoFactorTable).values({
                id: randomUUID(),
                userId: owner.id,
                secret: holderSecret,
                backupCodes: fresh.stored,
                verified: false,
              });
            }
          }
          await afterChange(tx, owner.id, sessionId);
          return { backupCodes: first ? fresh.codes : undefined };
        });
      } catch (err) {
        if (isDuplicateCredential(err)) {
          return apiError(c, 409, "passkey_exists", "This passkey is already added");
        }
        throw err;
      }
      if ("limit" in outcome) {
        return apiError(c, 409, "passkey_limit", `At most ${MAX_PASSKEYS} passkeys`);
      }
      const { backupCodes } = outcome;
      return c.json({ passkey: { id, name }, ...(backupCodes ? { backupCodes } : {}) }, 201);
    })
    .patch(
      "/passkeys/:id",
      requireOwner(resolveAuth),
      validate("param", idParam),
      validate("json", renameBody),
      async (c) => {
        const owner = c.get("owner")!;
        const { db } = authDeps(resolveAuth());
        const { id } = c.req.valid("param");
        const [row] = await db
          .update(passkeyTable)
          .set({ name: c.req.valid("json").name })
          .where(and(eq(passkeyTable.id, id), eq(passkeyTable.userId, owner.id)))
          .returning({ id: passkeyTable.id, name: passkeyTable.name });
        if (!row) return apiError(c, 404, "not_found", "Passkey not found");
        return c.json({ passkey: row });
      },
    )
    .delete(
      "/passkeys/:id",
      requireOwner(resolveAuth),
      validate("param", idParam),
      validate("json", passwordBody),
      async (c) => {
        const owner = c.get("owner")!;
        const sessionId = c.get("ownerSessionId")!;
        const auth = resolveAuth();
        const failed = await gate(c, auth, owner.id, c.req.valid("json").password);
        if (failed) return failed;
        const { db } = authDeps(auth);
        const { id } = c.req.valid("param");
        const after = await withFactorLock(db, owner.id, async (tx) => {
          const [deleted] = await tx
            .delete(passkeyTable)
            .where(and(eq(passkeyTable.id, id), eq(passkeyTable.userId, owner.id)))
            .returning({ id: passkeyTable.id });
          if (!deleted) return null;
          if (!hasSecondFactor(await readFactorState(tx, owner.id))) {
            // No factor left: the backup codes (and any unverified secret) go too.
            await tx.delete(twoFactorTable).where(eq(twoFactorTable.userId, owner.id));
          }
          return afterChange(tx, owner.id, sessionId);
        });
        if (!after) return apiError(c, 404, "not_found", "Passkey not found");
        return c.json({ removed: true, passwordOnly: !hasSecondFactor(after) });
      },
    )
    .post("/backup-codes", requireOwner(resolveAuth), validate("json", passwordBody), async (c) => {
      const owner = c.get("owner")!;
      const auth = resolveAuth();
      const failed = await gate(c, auth, owner.id, c.req.valid("json").password);
      if (failed) return failed;
      const { db } = authDeps(auth);
      const fresh = await newBackupCodes((await auth.$context).secretConfig);
      const issued = await withFactorLock(db, owner.id, async (tx) => {
        const state = await readFactorState(tx, owner.id);
        if (!hasSecondFactor(state) || !state.backupCodes) return false;
        await tx
          .update(twoFactorTable)
          .set({ backupCodes: fresh.stored })
          .where(eq(twoFactorTable.userId, owner.id));
        return true;
      });
      if (!issued) {
        return apiError(c, 409, "no_second_factor", "Backup codes need a second factor first");
      }
      return c.json({ backupCodes: fresh.codes });
    });
}
