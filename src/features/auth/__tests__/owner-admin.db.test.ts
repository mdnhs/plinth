import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { session as sessionTable, user as userTable } from "@/server/db/schema";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { createAuth } from "../server/auth";
import { createOwner, resetOwner } from "../server/owner-admin";
import { cookiesFrom, randomEmail, randomIp, randomPassword, secretFromUri, totp } from "./helpers";

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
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
    it("[AUTH-010] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const BASE = "http://localhost:3000";

describe.skipIf(Boolean(notReady))(
  "owner administration on the test database",
  { timeout: 30_000 },
  () => {
    const { db, pool } = createDb(testUrl as string);
    const auth = createAuth({
      db,
      secret: randomBytes(32).toString("hex"),
      baseURL: BASE,
      trustedOrigins: [BASE],
      production: false,
    });
    const app = createApp({ auth: () => auth });
    const deps = { auth, db };

    beforeEach(async () => {
      await resetTestDb();
    });
    afterAll(async () => {
      await pool.end();
    });

    function post(path: string, body: unknown, cookie?: string, ip = randomIp()) {
      const headers: Record<string, string> = {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": ip,
      };
      if (cookie) headers.cookie = cookie;
      return app.request(`/api/auth${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    }
    const getMe = (cookie?: string) =>
      app.request("/api/admin/me", {
        headers: { "x-forwarded-for": randomIp(), ...(cookie ? { cookie } : {}) },
      });

    /** Password sign-in, then the TOTP step with the given code; returns the final cookie and status. */
    async function signIn(email: string, password: string, code?: string) {
      const ip = randomIp();
      const first = await post("/sign-in/email", { email, password }, undefined, ip);
      let cookie = cookiesFrom(first);
      if (code === undefined) return { status: first.status, cookie };
      const second = await post("/two-factor/verify-totp", { code }, cookie, ip);
      cookie = cookiesFrom(second, cookie);
      return { status: second.status, cookie };
    }

    it("[AUTH-010] createOwner creates the single owner with TOTP and returns the otpauth URI and 10 backup codes", async () => {
      const email = randomEmail();
      const password = randomPassword();
      const result = await createOwner({ email, password }, deps);
      expect(result.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
      expect(new URL(result.otpauthUri).searchParams.get("issuer")).toBe("Plinth");
      expect(result.backupCodes).toHaveLength(10);
      expect(new Set(result.backupCodes).size).toBe(10);
      const [row] = await db.select().from(userTable).where(eq(userTable.email, email));
      expect(row?.twoFactorEnabled).toBe(true);
      // The password alone never gives a session: the second factor is required.
      const passwordOnly = await signIn(email, password);
      expect(passwordOnly.status).toBe(200);
      expect((await getMe(passwordOnly.cookie)).status).toBe(401);
      const full = await signIn(email, password, totp(secretFromUri(result.otpauthUri)));
      expect(full.status).toBe(200);
      expect((await getMe(full.cookie)).status).toBe(200);
    });

    it("[AUTH-010] createOwner uses the given issuer in the otpauth URI", async () => {
      const result = await createOwner(
        { email: randomEmail(), password: randomPassword() },
        { ...deps, issuer: "My Portfolio" },
      );
      expect(new URL(result.otpauthUri).searchParams.get("issuer")).toBe("My Portfolio");
    });

    it("[AUTH-010] createOwner refuses when an owner already exists and changes nothing", async () => {
      await createOwner({ email: randomEmail(), password: randomPassword() }, deps);
      await expect(
        createOwner({ email: randomEmail(), password: randomPassword() }, deps),
      ).rejects.toThrow(/owner already exists/i);
      expect(await db.select().from(userTable)).toHaveLength(1);
    });

    it("[AUTH-011] resetOwner replaces the password and the TOTP secret and signs everyone out", async () => {
      const email = randomEmail();
      const oldPassword = randomPassword();
      const created = await createOwner({ email, password: oldPassword }, deps);
      const oldSecret = secretFromUri(created.otpauthUri);
      const before = await signIn(email, oldPassword, totp(oldSecret));
      expect((await getMe(before.cookie)).status).toBe(200);

      const newPassword = randomPassword();
      const reset = await resetOwner({ password: newPassword }, deps);
      const newSecret = secretFromUri(reset.otpauthUri);
      expect(newSecret).not.toBe(oldSecret);
      expect(reset.backupCodes).toHaveLength(10);
      expect(reset.backupCodes).not.toEqual(created.backupCodes);

      expect((await getMe(before.cookie)).status).toBe(401);
      expect(await db.select().from(sessionTable)).toHaveLength(0);
      // Old password and old secret no longer work.
      expect((await signIn(email, oldPassword)).status).not.toBe(200);
      const oldCode = await signIn(email, newPassword, totp(oldSecret));
      expect(oldCode.status).not.toBe(200);
      // New password and new secret do.
      const after = await signIn(email, newPassword, totp(newSecret));
      expect(after.status).toBe(200);
      expect((await getMe(after.cookie)).status).toBe(200);
    });

    it("[AUTH-011] resetOwner refuses when no owner exists", async () => {
      await expect(resetOwner({ password: randomPassword() }, deps)).rejects.toThrow(
        /no owner exists/i,
      );
      expect(await db.select().from(userTable)).toHaveLength(0);
    });

    it("[AUTH-012] passwords shorter than 12 characters are rejected and create or change nothing", async () => {
      await expect(
        createOwner({ email: randomEmail(), password: "short-11-ch" }, deps),
      ).rejects.toThrow(/at least 12/);
      expect(await db.select().from(userTable)).toHaveLength(0);
      const email = randomEmail();
      const password = randomPassword();
      const created = await createOwner({ email, password }, deps);
      await expect(resetOwner({ password: "short-11-ch" }, deps)).rejects.toThrow(/at least 12/);
      const still = await signIn(email, password, totp(secretFromUri(created.otpauthUri)));
      expect(still.status).toBe(200);
    });

    it("[AUTH-012] neither function returns, logs or throws the password", async () => {
      const password = randomPassword();
      const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) =>
        vi.spyOn(console, name).mockImplementation(() => {}),
      );
      try {
        const created = await createOwner({ email: randomEmail(), password }, deps);
        const reset = await resetOwner({ password: randomPassword() }, deps);
        const rejected = await createOwner({ email: randomEmail(), password }, deps).catch(
          (e: Error) => e.message,
        );
        expect(JSON.stringify([created, reset, rejected])).not.toContain(password);
        expect(Object.keys(created).sort()).toEqual(["backupCodes", "otpauthUri"]);
        for (const spy of spies) {
          expect(JSON.stringify(spy.mock.calls)).not.toContain(password);
        }
      } finally {
        for (const spy of spies) spy.mockRestore();
      }
    });

    it("[AUTH-013] owner signs in with email, password and a generated TOTP code and reads /api/admin/me; without the TOTP step it gets 401", async () => {
      const email = randomEmail();
      const password = randomPassword();
      const { otpauthUri } = await createOwner({ email, password }, deps);

      expect((await getMe()).status).toBe(401);

      const noTotp = await signIn(email, password);
      expect(noTotp.status).toBe(200);
      expect((await getMe(noTotp.cookie)).status).toBe(401);

      const full = await signIn(email, password, totp(secretFromUri(otpauthUri)));
      expect(full.status).toBe(200);
      const me = await getMe(full.cookie);
      expect(me.status).toBe(200);
      expect(await me.json()).toEqual({ id: expect.any(String), email });
    });
  },
);
