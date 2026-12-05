import { createHash } from "node:crypto";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { getDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { getEnv, isProduction } from "@/server/env";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit } from "@/server/rate-limit/postgres";
import { markSessionSecondFactor, type SecondFactorMethod } from "./factors";
import {
  PASSKEY_OPTIONS_PATH,
  PASSKEY_VERIFY_PATH,
  passkeySecondFactor,
} from "./passkey-second-factor";
import { relyingPartyFrom, type RelyingParty } from "./webauthn";

/**
 * Issuer shown in authenticator apps when no site title is passed. The default site title (seed) is the same;
 * enrolment code (owner scripts) passes the stored site title as `issuer` per call.
 */
export const DEFAULT_ISSUER = "Plinth";

const DAY_SECONDS = 24 * 60 * 60;

export type AuthConfig = {
  db: Db;
  secret: string;
  /** Public origin of the app (BETTER_AUTH_URL); Better Auth always trusts it. */
  baseURL: string;
  /** Further origins allowed to call the API (for example NEXT_PUBLIC_SITE_URL). */
  trustedOrigins?: string[];
  /** Secure cookies; true on the production server. */
  production: boolean;
};

const rule = ({ limit, windowSeconds }: { limit: number; windowSeconds: number }) => ({
  window: windowSeconds,
  max: limit,
});

const LIMITED_PATHS = {
  "/sign-in/email": rule(budgets.auth),
  "/two-factor/verify-totp": rule(budgets.totp),
  "/two-factor/verify-backup-code": rule(budgets.totp),
  [PASSKEY_OPTIONS_PATH]: rule(budgets.totp),
  [PASSKEY_VERIFY_PATH]: rule(budgets.totp),
};

/** Paths whose new session passed a second factor (AUTH-044); our passkey endpoint marks its own session too. */
const FACTOR_BY_PATH: Record<string, SecondFactorMethod> = {
  "/two-factor/verify-totp": "totp",
  "/two-factor/verify-backup-code": "backup_code",
  [PASSKEY_VERIFY_PATH]: "passkey",
};

const MAX_IP_LENGTH = 45; // longest textual IPv6 address

/**
 * Better Auth's limiter key is `<ip>|<raw request path>`, and the path is attacker-chosen. Keep the three limited
 * paths as they are, collapse every other path to `other` (one bucket per client under the default 100/min rule),
 * and hash an over-long address part, so junk paths can neither grow the table nor the btree key.
 */
export function boundedRateLimitKey(key: string): string {
  const split = key.lastIndexOf("|");
  const ip = split === -1 ? "" : key.slice(0, split);
  const path = split === -1 ? key : key.slice(split + 1);
  const safeIp =
    ip.length <= MAX_IP_LENGTH
      ? ip
      : `h:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
  return `${safeIp}|${Object.hasOwn(LIMITED_PATHS, path) ? path : "other"}`;
}

const origin = (url: string) => new URL(url).origin;
const expectedOrigins = new WeakMap<object, string[]>();
export type AuthDeps = {
  db: Db;
  rp: RelyingParty;
  /** Test doubles only: replaces the database read of the AUTH-044 rule (allowed or not). */
  sessionAllowed?: (userId: string, sessionId: string | undefined) => Promise<boolean>;
};
const instanceDeps = new WeakMap<object, AuthDeps>();

/** The database and WebAuthn relying party an auth instance was built with (owner routes and guards use them). */
export function authDeps(auth: Auth): AuthDeps {
  const deps = instanceDeps.get(auth);
  if (!deps) throw new Error("auth instance was not built by createAuth");
  return deps;
}

/**
 * Registers the collaborators of an auth test double (only `src/features/auth/testing` calls this). An
 * unregistered object fails closed in every guard.
 */
export function bindAuthDeps(auth: object, deps: AuthDeps): void {
  instanceDeps.set(auth, deps);
}
const checked = new WeakMap<object, Promise<void>>();

/**
 * Fails closed unless Better Auth trusts exactly BETTER_AUTH_URL's origin plus the configured ones (deduplicated).
 * Better Auth also reads `BETTER_AUTH_TRUSTED_ORIGINS` from the environment; that would be a hidden fifth variable
 * widening the CSRF check, so its presence (or any other extra origin) makes every auth request fail with 500.
 * Memoized per instance.
 */
export function assertTrustedOrigins(auth: Auth): Promise<void> {
  let pending = checked.get(auth);
  if (!pending) {
    pending = (async () => {
      const expected = expectedOrigins.get(auth) ?? [];
      const actual = [...new Set((await auth.$context).trustedOrigins.filter(Boolean))];
      const extra = actual.filter((o) => !expected.includes(o));
      const missing = expected.filter((o) => !actual.includes(o));
      if (extra.length > 0 || missing.length > 0) {
        throw new Error(
          `Better Auth trusted origins differ from BETTER_AUTH_URL and NEXT_PUBLIC_SITE_URL (unset BETTER_AUTH_TRUSTED_ORIGINS): extra [${extra.join(", ")}], missing [${missing.join(", ")}]`,
        );
      }
    })();
    checked.set(auth, pending);
  }
  return pending;
}

export function createAuth(config: AuthConfig) {
  const trusted = [...new Set((config.trustedOrigins ?? []).map(origin))];
  const rp = relyingPartyFrom(config.baseURL, DEFAULT_ISSUER);
  const auth = buildAuth({ ...config, trustedOrigins: trusted }, rp);
  expectedOrigins.set(auth, [...new Set([origin(config.baseURL), ...trusted])]);
  instanceDeps.set(auth, { db: config.db, rp });
  return auth;
}

function buildAuth(
  { db, secret, baseURL, trustedOrigins = [], production }: AuthConfig,
  rp: RelyingParty,
) {
  return betterAuth({
    appName: DEFAULT_ISSUER,
    secret,
    baseURL,
    basePath: "/api/auth",
    trustedOrigins,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // Single owner, created by `pnpm owner:create`; nobody can register.
      disableSignUp: true,
      minPasswordLength: 12,
    },
    session: {
      expiresIn: 30 * DAY_SECONDS,
      updateAge: DAY_SECONDS,
    },
    databaseHooks: {
      session: {
        create: {
          // Records how the new session passed the second factor (AUTH-044). Every other new session starts
          // as password-only (null); the change-password wrapper copies the value to its rotated session.
          after: async (created, ctx) => {
            const method = FACTOR_BY_PATH[ctx?.path ?? ""];
            if (method) await markSessionSecondFactor(db, created.id, method);
          },
        },
      },
    },
    advanced: {
      // Better Auth skips its origin/CSRF check when NODE_ENV is "test"; pin it on so tests see production behaviour.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      useSecureCookies: production,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: production },
      // Vercel overwrites x-forwarded-for with the client address. Not the same key as clientKey in
      // server/middleware: Better Auth keys IPv6 addresses by their /64 prefix, and a header with several values (or
      // none valid) falls into one shared no-trusted-ip bucket, where clientKey takes the first value. Harmless on
      // Vercel, which always sends exactly one address.
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    },
    rateLimit: {
      // On in every environment, so tests exercise the same limits as production.
      enabled: true,
      window: 60,
      max: 100,
      customRules: LIMITED_PATHS,
      // Counted in our Postgres limiter (one atomic upsert, PLT-006), keyed by Better Auth's ip+path key, bounded.
      customStorage: {
        consume: async (key, { window, max }) => {
          const result = await rateLimit(
            "better-auth",
            boundedRateLimitKey(key),
            { limit: max, windowSeconds: window },
            { db },
          );
          return result.ok
            ? { allowed: true, retryAfter: null }
            : { allowed: false, retryAfter: result.retryAfterSeconds };
        },
      },
    },
    plugins: [
      twoFactor({
        issuer: DEFAULT_ISSUER,
        // TOTP only: no otpOptions.sendOTP, so OTP by email or SMS is not available.
        totpOptions: { digits: 6, period: 30 },
        backupCodeOptions: { amount: 10, length: 10 },
      }),
      // Passkeys only as the second step after the password (OD-126); Better Auth's passkey plugin is not used.
      passkeySecondFactor({ db, rp }),
    ],
  });
}

export type Auth = ReturnType<typeof buildAuth>;

let instance: Auth | undefined;

/** The app's Better Auth instance, built on first use from the four deployment variables. */
export function getAuth(): Auth {
  if (!instance) {
    const env = getEnv();
    instance = createAuth({
      db: getDb(),
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [env.NEXT_PUBLIC_SITE_URL],
      production: isProduction,
    });
  }
  return instance;
}
