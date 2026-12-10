import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, totp } from "@/features/auth/testing";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const testUrl = process.env.TEST_DATABASE_URL;
const notReady = await testDbNotReadyReason(testUrl);

describe.skipIf(Boolean(notReady))(
  "account & session admin API on test DB",
  { timeout: 30_000 },
  () => {
    const { db, pool } = createDb(testUrl as string);
    const ORIGIN = "http://localhost:3000";
    const auth = createAuth({
      db,
      secret: randomBytes(32).toString("hex"),
      baseURL: ORIGIN,
      trustedOrigins: [ORIGIN],
      production: false,
    });
    const app = createApp({ auth: () => auth, account: { db: () => db } });

    beforeEach(async () => {
      await resetTestDb();
    });

    afterAll(async () => {
      await pool.end();
    });

    async function signIn(email: string, password: string, secret: string) {
      const ip = `10.94.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
      const c = await app.request("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": ip },
        body: JSON.stringify({ email, password }),
      });
      const v = await app.request("/api/auth/two-factor/verify-totp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: ORIGIN,
          "x-forwarded-for": ip,
          cookie: cookiesFrom(c),
        },
        body: JSON.stringify({ code: totp(secret) }),
      });
      return cookiesFrom(v, cookiesFrom(c));
    }

    it("[AUTH-035] [AUTH-036] [AUTH-037] [AUTH-038] [AUTH-039] [AUTH-040] [AUTH-041] exposes owner account, changes password safely revoking other sessions, lists and revokes non-current sessions", async () => {
      const owner = await createTestOwner(auth);
      const cookieA = await signIn(owner.email, owner.password, owner.secret);
      const cookieB = await signIn(owner.email, owner.password, owner.secret);

      const meRes = await app.request("/api/admin/account", { headers: { cookie: cookieA } });
      expect(meRes.status).toBe(200);
      const me = await meRes.json();
      expect(me.email).toBe(owner.email);
      expect(me.twoFactorEnabled).toBe(true);
      expect(me.passwordUpdatedAt).toBeTruthy();

      // Sessions list includes 2 sessions, marks current accurately.
      const sessRes = await app.request("/api/admin/sessions", { headers: { cookie: cookieA } });
      expect(sessRes.status).toBe(200);
      const { sessions } = (await sessRes.json()) as {
        sessions: Array<{ id: string; current: boolean }>;
      };
      expect(sessions).toHaveLength(2);
      const current = sessions.find((s) => s.current)!;
      const other = sessions.find((s) => !s.current)!;

      // Cannot revoke active session.
      const selfDel = await app.request(`/api/admin/sessions/${current.id}`, {
        method: "DELETE",
        headers: { origin: ORIGIN, cookie: cookieA },
      });
      expect(selfDel.status).toBe(400);

      // Revoking other session invalidates cookieB.
      const delRes = await app.request(`/api/admin/sessions/${other.id}`, {
        method: "DELETE",
        headers: { origin: ORIGIN, cookie: cookieA },
      });
      expect(delRes.status).toBe(200);
      expect((await app.request("/api/admin/me", { headers: { cookie: cookieB } })).status).toBe(
        401,
      );

      // Wrong current password gives 400 validation_failed.
      const badPw = await app.request("/api/admin/account/password", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, cookie: cookieA },
        body: JSON.stringify({
          currentPassword: "wrong-password-long",
          newPassword: "new-strong-password-1234",
        }),
      });
      expect(badPw.status).toBe(400);

      const cookieD = await signIn(owner.email, owner.password, owner.secret);

      // Valid password rotation works and revokes other sessions (AUTH-039).
      const goodPw = await app.request("/api/admin/account/password", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, cookie: cookieA },
        body: JSON.stringify({
          currentPassword: owner.password,
          newPassword: "new-strong-password-1234",
        }),
      });
      expect(goodPw.status).toBe(200);
      const refreshedCookieA = cookiesFrom(goodPw, cookieA);
      expect(
        (await app.request("/api/admin/me", { headers: { cookie: refreshedCookieA } })).status,
      ).toBe(200);
      expect((await app.request("/api/admin/me", { headers: { cookie: cookieD } })).status).toBe(
        401,
      );

      const cookieC = await signIn(owner.email, "new-strong-password-1234", owner.secret);
      expect((await app.request("/api/admin/me", { headers: { cookie: cookieC } })).status).toBe(
        200,
      );
    });
  },
);

// Keep Pool reference unused lint-clean only if needed; using Pool for consistency with other specs.
void Pool;
