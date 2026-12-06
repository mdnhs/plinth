import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { session as sessionTable, user as userTable } from "@/server/db/schema";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import type { AppEnv } from "@/server/middleware";
import { createAuth } from "../server/auth";
import { requireOwner } from "../server/require-owner";
import {
  cookiesFrom,
  createTestOwner,
  randomEmail,
  randomIp,
  randomPassword,
  totp,
  wrongTotp,
  type TestOwner,
} from "./helpers";

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query(`select 1 from "user" limit 1`);
    await probe.query("select 1 from two_factor limit 1");
    return undefined;
  } catch {
    return "the auth tables are missing (migration not applied)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[AUTH-002] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const BASE = "http://localhost:3000";
const FOREIGN = "https://evil.example";
const DAY = 24 * 60 * 60;

describe.skipIf(Boolean(notReady))("better auth on the test database", { timeout: 30_000 }, () => {
  const { db, pool } = createDb(testUrl as string);
  // Secret generated per run; never a committed credential.
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const app = createApp({ auth: () => auth });

  // A small app proving what requireOwner exposes, and its origin check on a mutating route.
  const probe = new Hono<AppEnv>()
    .get(
      "/me",
      requireOwner(() => auth),
      (c) => c.json(c.get("owner") ?? null),
    )
    .post(
      "/mutate",
      requireOwner(() => auth),
      (c) => c.json({ ok: true }),
    );

  beforeEach(async () => {
    await resetTestDb();
  });
  afterAll(async () => {
    await pool.end();
  });

  type Opts = { ip?: string; cookie?: string; origin?: string | null };
  function post(
    path: string,
    body: unknown,
    { ip = randomIp(), cookie, origin = BASE }: Opts = {},
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    };
    if (origin) headers.origin = origin;
    if (cookie) headers.cookie = cookie;
    return app.request(`/api/auth${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  }
  function get(path: string, { ip = randomIp(), cookie }: Opts = {}) {
    const headers: Record<string, string> = { "x-forwarded-for": ip };
    if (cookie) headers.cookie = cookie;
    return app.request(path, { headers });
  }
  const sessionCookieSet = (res: Response) =>
    res.headers
      .getSetCookie()
      .some((line) => /session_token=[^;]+/.test(line) && !/max-age=0/i.test(line));

  async function challenge(owner: TestOwner, ip = randomIp()) {
    const res = await post(
      "/sign-in/email",
      { email: owner.email, password: owner.password },
      { ip },
    );
    expect(res.status).toBe(200);
    return { res, cookie: cookiesFrom(res), ip };
  }
  async function signIn(owner: TestOwner) {
    const { cookie, ip } = await challenge(owner);
    const res = await post("/two-factor/verify-totp", { code: totp(owner.secret) }, { ip, cookie });
    expect(res.status).toBe(200);
    return cookiesFrom(res, cookie);
  }

  it("[AUTH-001] Better Auth is mounted at /api/auth and sets an httpOnly, sameSite=lax session cookie", async () => {
    const owner = await createTestOwner(auth);
    const { cookie, ip } = await challenge(owner);
    const res = await post("/two-factor/verify-totp", { code: totp(owner.secret) }, { ip, cookie });
    expect(res.status).toBe(200);
    const line = res.headers.getSetCookie().find((l) => l.includes("session_token="));
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=Lax/i);
    expect(line).not.toMatch(/;\s*Secure/i); // http baseURL outside production
    const prod = createAuth({
      db,
      secret: randomBytes(32).toString("hex"),
      baseURL: BASE,
      production: true,
    });
    const attrs = (await prod.$context).authCookies.sessionToken.attributes;
    expect(attrs).toMatchObject({ secure: true, httpOnly: true, sameSite: "lax" });
  });

  it("[AUTH-002] public sign-up is disabled and creates no user", async () => {
    const email = randomEmail();
    const res = await post("/sign-up/email", {
      email,
      password: randomPassword(),
      name: "Intruder",
    });
    // Not reachable over HTTP (AUTH-049), and refused by Better Auth itself (disableSignUp) on a direct call.
    expect(res.status).toBe(404);
    await expect(
      auth.api.signUpEmail({ body: { email, password: randomPassword(), name: "Intruder" } }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await db.select().from(userTable).where(eq(userTable.email, email))).toHaveLength(0);
  });

  it("[PLT-002] /api/auth errors keep Better Auth's own shape and still carry x-request-id", async () => {
    const id = "auth-request-id-0001";
    // A malformed sign-in (no password) on an allowed path: Better Auth's own validation error.
    const res = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": randomIp(),
        "x-request-id": id,
        origin: BASE,
      },
      body: JSON.stringify({ email: randomEmail() }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.get("x-request-id")).toBe(id);
    const body = (await res.json()) as Record<string, unknown>;
    // The documented exception: Better Auth's client parses `{ code, message }`, so it is not wrapped in `error`.
    expect(body.error).toBeUndefined();
    expect(typeof body.code).toBe("string");
    expect(typeof body.message).toBe("string");

    const ok = await app.request("/api/auth/get-session", {
      headers: { "x-forwarded-for": randomIp() },
    });
    expect(ok.headers.get("x-request-id")).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("[AUTH-003] a correct password returns a TOTP challenge without a session; only a correct code signs in", async () => {
    const owner = await createTestOwner(auth);
    const { res, cookie, ip } = await challenge(owner);
    expect(await res.json()).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect(sessionCookieSet(res)).toBe(false);
    expect(
      await db.select().from(sessionTable).where(eq(sessionTable.userId, owner.id)),
    ).toHaveLength(0);
    expect((await get("/api/admin/me", { cookie })).status).toBe(401);

    const wrong = await post(
      "/two-factor/verify-totp",
      { code: wrongTotp(owner.secret) },
      { ip, cookie },
    );
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    expect(sessionCookieSet(wrong)).toBe(false);
    expect(
      await db.select().from(sessionTable).where(eq(sessionTable.userId, owner.id)),
    ).toHaveLength(0);

    // TOTP only: no OTP by email or SMS.
    const otp = await post("/two-factor/send-otp", {}, { ip, cookie });
    expect(otp.status).toBe(404);
    const verifyOtp = await post("/two-factor/verify-otp", { code: "123456" }, { ip, cookie });
    expect(verifyOtp.status).toBe(404);

    const ok = await post("/two-factor/verify-totp", { code: totp(owner.secret) }, { ip, cookie });
    expect(ok.status).toBe(200);
    expect(sessionCookieSet(ok)).toBe(true);
    const signedIn = cookiesFrom(ok, cookie);
    expect((await get("/api/admin/me", { cookie: signedIn })).status).toBe(200);
  });

  it("[AUTH-004] enabling TOTP returns 10 single-use backup codes", async () => {
    const owner = await createTestOwner(auth);
    expect(owner.backupCodes).toHaveLength(10);
    expect(new Set(owner.backupCodes).size).toBe(10);
    const [first, second] = owner.backupCodes as [string, string];

    const a = await challenge(owner);
    const used = await post(
      "/two-factor/verify-backup-code",
      { code: first },
      { ip: a.ip, cookie: a.cookie },
    );
    expect(used.status).toBe(200);
    expect(sessionCookieSet(used)).toBe(true);

    const b = await challenge(owner);
    const reused = await post(
      "/two-factor/verify-backup-code",
      { code: first },
      { ip: b.ip, cookie: b.cookie },
    );
    expect(reused.status).toBeGreaterThanOrEqual(400);
    expect(sessionCookieSet(reused)).toBe(false);
    const next = await post(
      "/two-factor/verify-backup-code",
      { code: second },
      { ip: b.ip, cookie: b.cookie },
    );
    expect(next.status).toBe(200);
  });

  it("[AUTH-004] two parallel uses of the same backup code: exactly one succeeds", async () => {
    const owner = await createTestOwner(auth);
    const code = owner.backupCodes[0]!;
    const [a, b] = await Promise.all([challenge(owner), challenge(owner)]);
    const results = await Promise.all([
      post("/two-factor/verify-backup-code", { code }, { ip: a.ip, cookie: a.cookie }),
      post("/two-factor/verify-backup-code", { code }, { ip: b.ip, cookie: b.cookie }),
    ]);
    expect(results.map((r) => r.status).filter((s) => s === 200)).toHaveLength(1);
    expect(results.filter(sessionCookieSet)).toHaveLength(1);
  });

  it("[AUTH-005] a junk 5 KB path under /api/auth gets the normal 404, not a 500 from the limiter", async () => {
    const res = await post(`/${"x".repeat(5000)}`, {});
    expect(res.status).toBe(404);
    const rows = await pool.query<{ len: number }>(
      "select max(length(key)) as len from rate_limit",
    );
    // Unknown paths stop at the allowlist (AUTH-049) before the limiter; any key written stays bounded.
    expect(rows.rows[0]!.len ?? 0).toBeLessThan(100);
  });

  it("[AUTH-005] the 6th sign-in in the auth window gets 429 rate_limited, even with the right password", async () => {
    const owner = await createTestOwner(auth);
    const ip = randomIp();
    for (let i = 0; i < 5; i++) {
      const res = await post(
        "/sign-in/email",
        { email: owner.email, password: `${owner.password}x` },
        { ip },
      );
      expect(res.status).toBe(401);
    }
    const sixth = await post(
      "/sign-in/email",
      { email: owner.email, password: owner.password },
      { ip },
    );
    expect(sixth.status).toBe(429);
    expect((await sixth.json()).error.code).toBe("rate_limited");
    expect(Number(sixth.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(sessionCookieSet(sixth)).toBe(false);
  });

  it("[AUTH-005] the 6th TOTP verification in the totp window gets 429 rate_limited, even with a correct code", async () => {
    const owner = await createTestOwner(auth);
    const { cookie, ip } = await challenge(owner);
    for (let i = 0; i < 5; i++) {
      const res = await post(
        "/two-factor/verify-totp",
        { code: wrongTotp(owner.secret) },
        { ip, cookie },
      );
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).not.toBe(429);
    }
    const sixth = await post(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { ip, cookie },
    );
    expect(sixth.status).toBe(429);
    expect((await sixth.json()).error.code).toBe("rate_limited");
    expect(sessionCookieSet(sixth)).toBe(false);
  });

  it("[AUTH-006] wrong email and wrong password give the same status, body and timing class", async () => {
    const owner = await createTestOwner(auth);
    // Time spent in the password KDF (scrypt) per request, measured inside the server: independent of Neon
    // latency, which dominates the wall-clock time (both paths are mostly database round trips).
    const password = (await auth.$context).password;
    const original = { hash: password.hash, verify: password.verify };
    let kdfMs = 0;
    const timed =
      <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
      async (...args: A) => {
        const started = performance.now();
        try {
          return await fn(...args);
        } finally {
          kdfMs += performance.now() - started;
        }
      };
    password.hash = timed(original.hash);
    password.verify = timed(original.verify);
    const attempt = async (email: string, pw: string) => {
      kdfMs = 0;
      const started = performance.now();
      const res = await post("/sign-in/email", { email, password: pw });
      return { status: res.status, body: await res.json(), ms: performance.now() - started, kdfMs };
    };
    const SAMPLES = 7;
    const unknown: Awaited<ReturnType<typeof attempt>>[] = [];
    const wrong: Awaited<ReturnType<typeof attempt>>[] = [];
    try {
      for (let i = 0; i < SAMPLES; i++) {
        // Interleaved, so a slow patch of latency or CPU hits both series alike.
        unknown.push(await attempt(randomEmail(), owner.password));
        wrong.push(await attempt(owner.email, `${owner.password}x`));
      }
    } finally {
      Object.assign(password, original);
    }
    for (const r of [...unknown, ...wrong]) {
      expect(r.status).toBe(wrong[0]!.status);
      expect(r.body).toEqual(wrong[0]!.body);
    }
    expect(wrong[0]!.status).toBe(401);
    // Same timing class: an unknown email still pays for one KDF run (Better Auth hashes a dummy).
    // Verified by mutation (2026-11-25, two runs each): normally KDF ratio 0.97 (about 42 ms of scrypt on both
    // paths), wall ratio 0.74. With `emailAndPassword.password.hash` made instant (no dummy work) the KDF ratio
    // was 0.00 and this test failed, while the wall ratio only moved to 0.53: wall clock alone cannot tell the
    // two apart reliably, so it is kept only as a loose sanity bound.
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    const kdfRatio = median(unknown.map((r) => r.kdfMs)) / median(wrong.map((r) => r.kdfMs));
    const wallRatio = median(unknown.map((r) => r.ms)) / median(wrong.map((r) => r.ms));
    expect(median(wrong.map((r) => r.kdfMs))).toBeGreaterThan(5);
    expect(kdfRatio).toBeGreaterThan(0.5);
    expect(kdfRatio).toBeLessThan(2);
    expect(wallRatio).toBeGreaterThan(0.25);
    expect(wallRatio).toBeLessThan(4);
  });

  it("[AUTH-007] requireOwner gives 401 without a session and exposes the owner with one", async () => {
    const owner = await createTestOwner(auth);
    const anonymous = await get("/api/admin/me");
    expect(anonymous.status).toBe(401);
    expect((await anonymous.json()).error.code).toBe("unauthorized");
    const cookie = await signIn(owner);
    expect((await get("/api/admin/me", { cookie })).status).toBe(200);
    const me = await probe.request("/me", { headers: { cookie } });
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({ id: owner.id, email: owner.email });
  });

  it("[AUTH-043] a user without any second factor signs in with the password alone and is the owner (OD-127)", async () => {
    const ctx = await auth.$context;
    const email = randomEmail();
    const password = randomPassword();
    const u = await ctx.internalAdapter.createUser(
      { email, name: "No 2FA", emailVerified: true },
      { method: "admin" },
    );
    await ctx.internalAdapter.linkAccount({
      userId: u.id,
      providerId: "credential",
      accountId: u.id,
      password: await ctx.password.hash(password),
    });
    const res = await post("/sign-in/email", { email, password });
    expect(res.status).toBe(200);
    expect(sessionCookieSet(res)).toBe(true);
    expect((await get("/api/admin/me", { cookie: cookiesFrom(res) })).status).toBe(200);
  });

  it("[AUTH-008] sessions last 30 days, are extended after 24 hours of use and die on sign-out", async () => {
    expect(auth.options.session).toMatchObject({ expiresIn: 30 * DAY, updateAge: DAY });
    const owner = await createTestOwner(auth);
    const cookie = await signIn(owner);
    const [row] = await db.select().from(sessionTable).where(eq(sessionTable.userId, owner.id));
    const left = (row!.expiresAt.getTime() - Date.now()) / 1000;
    expect(left).toBeGreaterThan(30 * DAY - 120);
    expect(left).toBeLessThanOrEqual(30 * DAY + 5);

    // Pretend the session was issued two days ago: the next use extends it to a fresh 30 days.
    const aged = new Date(Date.now() + 28 * DAY * 1000);
    await db.update(sessionTable).set({ expiresAt: aged }).where(eq(sessionTable.id, row!.id));
    expect((await get("/api/admin/me", { cookie })).status).toBe(200);
    const [extended] = await db.select().from(sessionTable).where(eq(sessionTable.id, row!.id));
    expect(extended!.expiresAt.getTime()).toBeGreaterThan(aged.getTime() + DAY * 1000);

    const out = await post("/sign-out", {}, { cookie });
    expect(out.status).toBe(200);
    expect(await db.select().from(sessionTable).where(eq(sessionTable.id, row!.id))).toHaveLength(
      0,
    );
    expect((await get("/api/admin/me", { cookie })).status).toBe(401);
  });

  it("[AUTH-008] an expired session is rejected", async () => {
    const owner = await createTestOwner(auth);
    const cookie = await signIn(owner);
    await db
      .update(sessionTable)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessionTable.userId, owner.id));
    expect((await get("/api/admin/me", { cookie })).status).toBe(401);
  });

  it("[AUTH-009] requests from a foreign Origin are rejected by Better Auth and by requireOwner", async () => {
    const owner = await createTestOwner(auth);
    const foreignSignIn = await post(
      "/sign-in/email",
      { email: owner.email, password: owner.password },
      { origin: FOREIGN },
    );
    expect(foreignSignIn.status).toBe(403);
    expect(sessionCookieSet(foreignSignIn)).toBe(false);

    const cookie = await signIn(owner);
    const foreignSignOut = await post("/sign-out", {}, { cookie, origin: FOREIGN });
    expect(foreignSignOut.status).toBe(403);
    expect((await get("/api/admin/me", { cookie })).status).toBe(200);

    const mutate = (origin?: string) =>
      probe.request("/mutate", {
        method: "POST",
        headers: { cookie, ...(origin ? { origin } : {}) },
      });
    const foreign = await mutate(FOREIGN);
    expect(foreign.status).toBe(403);
    expect((await foreign.json()).error.code).toBe("forbidden");
    expect((await mutate()).status).toBe(403);
    expect((await mutate(BASE)).status).toBe(200);
  });
});
