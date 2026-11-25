import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { getDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { getEnv, isProduction } from "@/server/env";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit } from "@/server/rate-limit/postgres";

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

export function createAuth({ db, secret, baseURL, trustedOrigins = [], production }: AuthConfig) {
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
    advanced: {
      // Better Auth skips its origin/CSRF check when NODE_ENV is "test"; pin it on so tests see production behaviour.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      useSecureCookies: production,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: production },
      // Vercel overwrites x-forwarded-for with the client address (same key as clientKey in server/middleware).
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    },
    rateLimit: {
      // On in every environment, so tests exercise the same limits as production.
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": rule(budgets.auth),
        "/two-factor/verify-totp": rule(budgets.totp),
        "/two-factor/verify-backup-code": rule(budgets.totp),
      },
      // Counted in our Postgres limiter (one atomic upsert, PLT-006), keyed by Better Auth's ip+path key.
      customStorage: {
        consume: async (key, { window, max }) => {
          const result = await rateLimit(
            "better-auth",
            key,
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
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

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
