import { randomBytes, generateKeyPairSync } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import {
  passkey as passkeyTable,
  session as sessionTable,
  twoFactor as twoFactorTable,
  user as userTable,
} from "@/server/db/schema";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { assertion, attest, newSoftCredential, type SoftCredential } from "../testing";
import { createAuth } from "../server/auth";
import { resetOwner } from "../server/owner-admin";
import {
  cookiesFrom,
  createTestOwner,
  randomEmail,
  randomIp,
  randomPassword,
  secretFromUri,
  totp,
  wrongTotp,
} from "./helpers";

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select second_factor from session limit 1");
    await probe.query("select 1 from passkey limit 1");
    return undefined;
  } catch {
    return "the passkey migration (0008) is not applied";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[AUTH-043] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const BASE = "http://localhost:3000";
const FOREIGN = "https://evil.example";

type Owner = { id: string; email: string; password: string };

describe.skipIf(Boolean(notReady))("second factors (TOTP, passkeys)", { timeout: 60_000 }, () => {
  const { db, pool } = createDb(testUrl as string);
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const app = createApp({ auth: () => auth });

  beforeEach(async () => {
    await resetTestDb();
  });
  afterAll(async () => {
    await pool.end();
  });

  type Opts = { ip?: string; cookie?: string; origin?: string | null };
  function call(method: string, url: string, body: unknown, opts: Opts = {}) {
    const { ip = randomIp(), cookie, origin = BASE } = opts;
    const headers: Record<string, string> = { "x-forwarded-for": ip };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (origin) headers.origin = origin;
    if (cookie) headers.cookie = cookie;
    return app.request(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  const authPost = (path: string, body: unknown, opts?: Opts) =>
    call("POST", `/api/auth${path}`, body, opts);
  const sec = (method: string, path: string, body: unknown, cookie: string, opts: Opts = {}) =>
    call(method, `/api/admin/security${path}`, body, { ...opts, cookie });
  const me = (cookie: string) => call("GET", "/api/admin/me", undefined, { cookie });

  async function passwordOnlyOwner(): Promise<Owner> {
    const ctx = await auth.$context;
    const email = randomEmail();
    const password = randomPassword();
    const u = await ctx.internalAdapter.createUser(
      { email, name: "Owner", emailVerified: true },
      { method: "admin" },
    );
    await ctx.internalAdapter.linkAccount({
      userId: u.id,
      providerId: "credential",
      accountId: u.id,
      password: await ctx.password.hash(password),
    });
    return { id: u.id, email, password };
  }

  async function passwordSignIn(owner: Owner, ip = randomIp()) {
    const res = await authPost(
      "/sign-in/email",
      { email: owner.email, password: owner.password },
      { ip },
    );
    expect(res.status).toBe(200);
    return { body: (await res.json()) as Record<string, unknown>, cookie: cookiesFrom(res), ip };
  }

  async function addPasskey(owner: Owner, cookie: string, cred = newSoftCredential()) {
    const options = await sec("POST", "/passkeys/options", { password: owner.password }, cookie);
    expect(options.status).toBe(200);
    const json = (await options.json()) as { challenge: string; rp: { id: string } };
    const res = await sec(
      "POST",
      "/passkeys",
      { password: owner.password, name: "Laptop", response: attest(cred, json, { origin: BASE }) },
      cookie,
    );
    expect(res.status).toBe(201);
    return {
      cred,
      body: (await res.json()) as { passkey: { id: string }; backupCodes?: string[] },
    };
  }

  async function passkeyStep(
    pendingCookie: string,
    cred: SoftCredential,
    tweak: Partial<Parameters<typeof assertion>[2]> = {},
  ) {
    const options = await authPost("/two-factor/passkey/options", {}, { cookie: pendingCookie });
    expect(options.status).toBe(200);
    const json = (await options.json()) as { challenge: string; rpId: string };
    const res = await authPost(
      "/two-factor/verify-passkey",
      { response: assertion(cred, json, { origin: BASE, ...tweak }) },
      { cookie: pendingCookie },
    );
    return res;
  }

  const secondFactorOf = async (userId: string) =>
    (await db.select().from(sessionTable).where(eq(sessionTable.userId, userId))).map(
      (s) => s.secondFactor,
    );

  it("[AUTH-043] the challenge fires correctly for TOTP only, passkey only, both and none", async () => {
    // None: password alone is admin access.
    const none = await passwordOnlyOwner();
    const plain = await passwordSignIn(none);
    expect(plain.body.twoFactorRedirect).toBeUndefined();
    expect((await me(plain.cookie)).status).toBe(200);

    // Passkey only: challenged, no TOTP method, TOTP refused, passkey passes.
    const { cred } = await addPasskey(none, plain.cookie);
    expect(
      (await db.select().from(userTable).where(eq(userTable.id, none.id)))[0]!.twoFactorEnabled,
    ).toBe(true);
    const pending = await passwordSignIn(none);
    expect(pending.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: [] });
    expect((await me(pending.cookie)).status).toBe(401);
    const totpTry = await authPost(
      "/two-factor/verify-totp",
      { code: "123456" },
      { cookie: pending.cookie },
    );
    expect(totpTry.status).toBeGreaterThanOrEqual(400);
    const ok = await passkeyStep(pending.cookie, cred);
    expect(ok.status).toBe(200);
    expect((await me(cookiesFrom(ok, pending.cookie))).status).toBe(200);

    // TOTP only.
    const totpOwner = await createTestOwner(auth);
    const t = await passwordSignIn(totpOwner);
    expect(t.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect((await me(t.cookie)).status).toBe(401);

    // Both: TOTP and passkey each pass.
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(totpOwner.secret) },
      { cookie: t.cookie },
    );
    const both = cookiesFrom(v, t.cookie);
    const added = await addPasskey(totpOwner, both);
    const p1 = await passwordSignIn(totpOwner);
    expect(p1.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect((await passkeyStep(p1.cookie, added.cred)).status).toBe(200);
    const p2 = await passwordSignIn(totpOwner);
    const viaTotp = await authPost(
      "/two-factor/verify-totp",
      { code: totp(totpOwner.secret, Date.now() + 30_000) },
      { cookie: p2.cookie },
    );
    expect(viaTotp.status).toBe(200);
  });

  it("[AUTH-044] a password-only session never counts while a factor exists (also when flag and rows disagree)", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    expect((await me(cookie)).status).toBe(200);
    expect(await secondFactorOf(owner.id)).toEqual([null]);

    // A passkey row appears outside the owner routes: the old session no longer counts.
    await db.insert(passkeyTable).values({
      id: "pk-x",
      userId: owner.id,
      credentialID: "cred-x",
      publicKey: "AA==",
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
    });
    expect((await me(cookie)).status).toBe(401);
    await db.delete(passkeyTable);
    expect((await me(cookie)).status).toBe(200);

    // The flag alone (no factor rows) also fails closed.
    await db.update(userTable).set({ twoFactorEnabled: true }).where(eq(userTable.id, owner.id));
    expect((await me(cookie)).status).toBe(401);
  });

  it("[AUTH-044] sessions record how they passed; change-password keeps the value", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    const cookie = cookiesFrom(v, p.cookie);
    expect(await secondFactorOf(owner.id)).toEqual(["totp"]);

    const newPassword = randomPassword();
    const changed = await call(
      "POST",
      "/api/admin/account/password",
      { currentPassword: owner.password, newPassword },
      { cookie },
    );
    expect(changed.status).toBe(200);
    const rotated = cookiesFrom(changed, cookie);
    expect((await me(rotated)).status).toBe(200);
    expect(await secondFactorOf(owner.id)).toEqual(["totp"]);

    const b = await passwordSignIn({ ...owner, password: newPassword });
    const backup = await authPost(
      "/two-factor/verify-backup-code",
      { code: owner.backupCodes[0] },
      { cookie: b.cookie },
    );
    expect(backup.status).toBe(200);
    expect((await secondFactorOf(owner.id)).sort()).toEqual(["backup_code", "totp"]);
  });

  it("[AUTH-045] a passkey second step creates the session, bumps the counter and lastUsedAt", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { cred } = await addPasskey(owner, cookie);
    const pending = await passwordSignIn(owner);

    const options = await authPost("/two-factor/passkey/options", {}, { cookie: pending.cookie });
    const json = (await options.json()) as {
      rpId: string;
      userVerification: string;
      allowCredentials: { id: string }[];
    };
    expect(json.rpId).toBe("localhost");
    expect(json.userVerification).toBe("required");
    expect(json.allowCredentials.map((c) => c.id)).toEqual([cred.id.toString("base64url")]);

    const res = await authPost(
      "/two-factor/verify-passkey",
      { response: assertion(cred, json as never, { origin: BASE }) },
      { cookie: pending.cookie },
    );
    expect(res.status).toBe(200);
    const signedIn = cookiesFrom(res, pending.cookie);
    expect((await me(signedIn)).status).toBe(200);
    const [row] = await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id));
    expect(row!.counter).toBe(cred.counter);
    expect(row!.lastUsedAt).toBeInstanceOf(Date);
    expect(await secondFactorOf(owner.id)).toContain("passkey");
  });

  it("[AUTH-046] passkey bypass attempts never create a session", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { cred } = await addPasskey(owner, cookie);
    const other = await passwordOnlyOwner();
    const otherSession = await passwordSignIn(other);
    const { cred: otherCred } = await addPasskey(other, otherSession.cookie);
    await db.delete(sessionTable);

    const sessions = async () => db.select().from(sessionTable);

    // No pending challenge: neither options nor verify.
    expect((await authPost("/two-factor/passkey/options", {})).status).toBe(401);
    const fake = assertion(cred, { challenge: "AAAA", rpId: "localhost" }, { origin: BASE });
    expect((await authPost("/two-factor/verify-passkey", { response: fake })).status).toBe(401);

    // Another user's credential with this user's pending challenge.
    const pending = await passwordSignIn(owner);
    expect((await passkeyStep(pending.cookie, otherCred)).status).toBe(401);
    // No user verification, a wrong origin, a wrong rpID, a foreign signer.
    expect((await passkeyStep(pending.cookie, cred, { uv: false })).status).toBe(401);
    expect((await passkeyStep(pending.cookie, cred, { origin: FOREIGN })).status).toBe(401);
    expect((await passkeyStep(pending.cookie, cred, { rpID: "evil.example" })).status).toBe(401);
    expect(await sessions()).toHaveLength(0);

    // A replayed challenge: a verified assertion cannot be sent again with a new pending challenge, and a used
    // WebAuthn challenge is gone even when the first try failed.
    const p2 = await passwordSignIn(owner);
    const opt = await authPost("/two-factor/passkey/options", {}, { cookie: p2.cookie });
    const json = (await opt.json()) as { challenge: string; rpId: string };
    const { privateKey: wrongKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const bad = await authPost(
      "/two-factor/verify-passkey",
      { response: assertion(cred, json, { origin: BASE }, wrongKey) },
      { cookie: p2.cookie },
    );
    expect(bad.status).toBe(401);
    const good = assertion(cred, json, { origin: BASE });
    expect(
      (await authPost("/two-factor/verify-passkey", { response: good }, { cookie: p2.cookie }))
        .status,
    ).toBe(401);
    expect(await sessions()).toHaveLength(0);

    const p3 = await passwordSignIn(owner);
    const opt3 = await authPost("/two-factor/passkey/options", {}, { cookie: p3.cookie });
    const verified = assertion(cred, (await opt3.json()) as { challenge: string; rpId: string }, {
      origin: BASE,
    });
    const ok = await authPost(
      "/two-factor/verify-passkey",
      { response: verified },
      { cookie: p3.cookie },
    );
    expect(ok.status).toBe(200);
    expect(await sessions()).toHaveLength(1);
    // Replay of the assertion that just verified, against a new pending challenge (with and without new options):
    // its WebAuthn challenge was consumed, so it never verifies again.
    const p4 = await passwordSignIn(owner);
    expect(
      (await authPost("/two-factor/verify-passkey", { response: verified }, { cookie: p4.cookie }))
        .status,
    ).toBe(401);
    expect((await authPost("/two-factor/passkey/options", {}, { cookie: p4.cookie })).status).toBe(
      200,
    );
    expect(
      (await authPost("/two-factor/verify-passkey", { response: verified }, { cookie: p4.cookie }))
        .status,
    ).toBe(401);
    expect(await sessions()).toHaveLength(1);
    // The pending challenge is single use: the same cookie cannot mint a second session.
    expect((await authPost("/two-factor/passkey/options", {}, { cookie: p3.cookie })).status).toBe(
      401,
    );
    expect(await sessions()).toHaveLength(1);

    // Better Auth's passkey plugin (password-less sign-in) does not exist.
    for (const path of [
      "/sign-in/passkey",
      "/passkey/verify-authentication",
      "/passkey/generate-authenticate-options",
    ]) {
      expect((await authPost(path, {})).status).toBe(404);
    }
    expect((auth.api as Record<string, unknown>).signInPasskey).toBeUndefined();
    expect((auth.api as Record<string, unknown>).verifyPasskeyAuthentication).toBeUndefined();
  });

  it("[AUTH-047] passkey verification has the TOTP limits: IP budget and the per-challenge attempt cap", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { cred } = await addPasskey(owner, cookie);

    // Per-challenge cap: 5 failures (from different addresses) cancel the challenge, even for a good passkey.
    const pending = await passwordSignIn(owner);
    for (let i = 0; i < 5; i++) {
      const res = await authPost(
        "/two-factor/verify-passkey",
        { response: assertion(cred, { challenge: "AAAA", rpId: "localhost" }, { origin: BASE }) },
        { cookie: pending.cookie },
      );
      expect(res.status).toBe(401);
    }
    const capped = await authPost(
      "/two-factor/verify-passkey",
      { response: assertion(cred, { challenge: "AAAA", rpId: "localhost" }, { origin: BASE }) },
      { cookie: pending.cookie },
    );
    expect(capped.status).toBe(400);
    expect(
      (await authPost("/two-factor/passkey/options", {}, { cookie: pending.cookie })).status,
    ).toBe(401);

    // IP budget (totp: 5 per window): the 6th request from one address is 429.
    const ip = randomIp();
    const p2 = await passwordSignIn(owner);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await authPost("/two-factor/passkey/options", {}, { cookie: p2.cookie, ip });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });

  it("[AUTH-048] trustDevice is refused on the TOTP and backup-code verification", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const res = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret), trustDevice: true },
      { cookie: p.cookie },
    );
    expect(res.status).toBe(400);
    const backup = await authPost(
      "/two-factor/verify-backup-code",
      { code: owner.backupCodes[0], trustDevice: true },
      { cookie: p.cookie },
    );
    expect(backup.status).toBe(400);
    expect(await db.select().from(sessionTable)).toHaveLength(0);
  });

  it("[AUTH-049] only the allow-listed Better Auth paths answer over HTTP", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    const cookie = cookiesFrom(v, p.cookie);
    for (const path of [
      "/two-factor/enable",
      "/two-factor/disable",
      "/two-factor/generate-backup-codes",
      "/two-factor/get-totp-uri",
      "/two-factor/pending-methods",
      "/change-password",
      "/sign-up/email",
      "/list-sessions",
    ]) {
      const res = await authPost(path, { password: owner.password }, { cookie });
      expect(res.status, path).toBe(404);
    }
    expect((await call("GET", "/api/auth/sign-in/email", undefined)).status).toBe(404);
    expect((await call("GET", "/api/auth/get-session", undefined, { cookie })).status).toBe(200);
    // TOTP is still on: the disable attempt did nothing.
    expect(
      (await db.select().from(userTable).where(eq(userTable.id, owner.id)))[0]!.twoFactorEnabled,
    ).toBe(true);
  });

  it("[AUTH-050] GET /api/admin/security lists factors without secrets; owner-only and origin-checked", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    expect((await call("GET", "/api/admin/security", undefined)).status).toBe(401);
    const empty = await (await sec("GET", "", undefined, cookie)).json();
    expect(empty).toEqual({
      totp: { enabled: false },
      passkeys: [],
      backupCodes: { available: false },
      passwordOnly: true,
    });
    await addPasskey(owner, cookie);
    const listed = (await (await sec("GET", "", undefined, cookie)).json()) as {
      passkeys: Record<string, unknown>[];
      passwordOnly: boolean;
    };
    expect(listed.passwordOnly).toBe(false);
    expect(Object.keys(listed.passkeys[0]!).sort()).toEqual([
      "createdAt",
      "id",
      "lastUsedAt",
      "name",
    ]);
    const foreign = await sec("POST", "/totp/start", { password: owner.password }, cookie, {
      origin: FOREIGN,
    });
    expect(foreign.status).toBe(403);
  });

  it("[AUTH-050] password re-entry is rate limited per owner (security budget)", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (await sec("POST", "/totp/start", { password: "wrong-password!" }, cookie)).status,
      );
    }
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it("[AUTH-051] adding the authenticator: password, then activation only with a correct code; codes once", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const other = await passwordSignIn(owner);

    const wrongPw = await sec("POST", "/totp/start", { password: "not-the-password" }, cookie);
    expect(wrongPw.status).toBe(400);
    expect((await wrongPw.json()).error.issues[0].path).toEqual(["password"]);

    const start = await sec("POST", "/totp/start", { password: owner.password }, cookie);
    expect(start.status).toBe(200);
    const { totpURI, manualKey } = (await start.json()) as { totpURI: string; manualKey: string };
    const secret = secretFromUri(totpURI);
    expect(manualKey).toBe(secret);
    // Not active yet: sign-in still needs only the password.
    expect((await passwordSignIn(owner)).body.twoFactorRedirect).toBeUndefined();

    const wrong = await sec(
      "POST",
      "/totp/activate",
      { password: owner.password, code: wrongTotp(secret) },
      cookie,
    );
    expect(wrong.status).toBe(400);
    expect((await wrong.json()).error.issues[0].path).toEqual(["code"]);
    expect((await (await sec("GET", "", undefined, cookie)).json()).totp.enabled).toBe(false);

    const ok = await sec(
      "POST",
      "/totp/activate",
      { password: owner.password, code: totp(secret) },
      cookie,
    );
    expect(ok.status).toBe(200);
    const { backupCodes } = (await ok.json()) as { backupCodes: string[] };
    expect(backupCodes).toHaveLength(10);
    expect((await me(cookie)).status).toBe(200);
    expect((await me(other.cookie)).status).toBe(401);
    expect(await secondFactorOf(owner.id)).toEqual(["enrolment"]);
    expect((await sec("POST", "/totp/start", { password: owner.password }, cookie)).status).toBe(
      409,
    );

    const p = await passwordSignIn(owner);
    expect(p.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    const b = await authPost(
      "/two-factor/verify-backup-code",
      { code: backupCodes[0] },
      { cookie: p.cookie },
    );
    expect(b.status).toBe(200);
  });

  it("[AUTH-051] a passkey-only account adding the authenticator keeps its backup codes", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { body } = await addPasskey(owner, cookie);
    const codes = body.backupCodes!;
    expect(codes).toHaveLength(10);
    const start = await sec("POST", "/totp/start", { password: owner.password }, cookie);
    const secret = secretFromUri(((await start.json()) as { totpURI: string }).totpURI);
    const ok = await sec(
      "POST",
      "/totp/activate",
      { password: owner.password, code: totp(secret) },
      cookie,
    );
    expect(await ok.json()).toEqual({ enabled: true });
    const p = await passwordSignIn(owner);
    expect(p.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    const b = await authPost(
      "/two-factor/verify-backup-code",
      { code: codes[0] },
      { cookie: p.cookie },
    );
    expect(b.status).toBe(200);
  });

  it("[AUTH-052] removing the authenticator: passkeys keep codes; the last factor leaves password-only", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    let cookie = cookiesFrom(v, p.cookie);
    const { cred } = await addPasskey(owner, cookie);

    expect((await sec("DELETE", "/totp", {}, cookie)).status).toBe(400);
    expect((await sec("DELETE", "/totp", { password: "wrong-password!" }, cookie)).status).toBe(
      400,
    );
    const removed = await sec("DELETE", "/totp", { password: owner.password }, cookie);
    expect(await removed.json()).toEqual({ removed: true, passwordOnly: false });
    // The old app's codes never work again; the passkey and the backup codes still do.
    const p2 = await passwordSignIn(owner);
    expect(p2.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: [] });
    const old = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p2.cookie },
    );
    expect(old.status).toBeGreaterThanOrEqual(400);
    const bc = await authPost(
      "/two-factor/verify-backup-code",
      { code: owner.backupCodes[1] },
      { cookie: p2.cookie },
    );
    expect(bc.status).toBe(200);

    // Re-add TOTP, then remove the passkey and finally TOTP: password-only, backup codes gone.
    const p3 = await passwordSignIn(owner);
    const ok = await passkeyStep(p3.cookie, cred);
    cookie = cookiesFrom(ok, p3.cookie);
    const [pk] = await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id));
    expect(
      (await sec("DELETE", `/passkeys/${pk!.id}`, { password: owner.password }, cookie)).status,
    ).toBe(200);
    expect(
      await db.select().from(twoFactorTable).where(eq(twoFactorTable.userId, owner.id)),
    ).toHaveLength(0);
    const after = await passwordSignIn(owner);
    expect(after.body.twoFactorRedirect).toBeUndefined();
    expect((await me(after.cookie)).status).toBe(200);
  });

  it("[AUTH-052] removing the only authenticator deletes the backup codes and is allowed at any time (OD-127)", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    const cookie = cookiesFrom(v, p.cookie);
    const res = await sec("DELETE", "/totp", { password: owner.password }, cookie);
    expect(await res.json()).toEqual({ removed: true, passwordOnly: true });
    expect(await db.select().from(twoFactorTable)).toHaveLength(0);
    expect(
      (await db.select().from(userTable).where(eq(userTable.id, owner.id)))[0]!.twoFactorEnabled,
    ).toBe(false);
    expect((await me(cookie)).status).toBe(200);
  });

  it("[AUTH-053] adding a passkey: password, single-use challenge, user verification and origin from BETTER_AUTH_URL", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const other = await passwordSignIn(owner);
    expect(
      (await sec("POST", "/passkeys/options", { password: "wrong-password!" }, cookie)).status,
    ).toBe(400);

    const register = async (
      tweak: Partial<Parameters<typeof attest>[2]>,
      cred = newSoftCredential(),
    ) => {
      const o = await sec("POST", "/passkeys/options", { password: owner.password }, cookie);
      const json = (await o.json()) as {
        challenge: string;
        rp: { id: string };
        authenticatorSelection: { userVerification: string };
        attestation: string;
      };
      expect(json.rp.id).toBe("localhost");
      expect(json.authenticatorSelection.userVerification).toBe("required");
      expect(json.attestation).toBe("none");
      const response = attest(cred, json, { origin: BASE, ...tweak });
      const res = await sec("POST", "/passkeys", { password: owner.password, response }, cookie);
      return { res, response };
    };
    expect((await register({ uv: false })).res.status).toBe(400);
    expect((await register({ origin: FOREIGN })).res.status).toBe(400);
    expect((await register({ rpID: "evil.example" })).res.status).toBe(400);
    expect(await db.select().from(passkeyTable)).toHaveLength(0);

    const { res, response } = await register({});
    expect(res.status).toBe(201);
    const body = (await res.json()) as { passkey: { name: string }; backupCodes: string[] };
    expect(body.passkey.name).toBe("Passkey");
    expect(body.backupCodes).toHaveLength(10);
    // Replay of the same registration: the challenge is gone.
    const replay = await sec("POST", "/passkeys", { password: owner.password, response }, cookie);
    expect(replay.status).toBe(400);
    expect((await me(other.cookie)).status).toBe(401);
    expect((await me(cookie)).status).toBe(200);
  });

  it("[AUTH-054] rename and delete a passkey; another user's passkey is 404; the last one removes the codes", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { body } = await addPasskey(owner, cookie);
    const id = body.passkey.id;
    const renamed = await sec("PATCH", `/passkeys/${id}`, { name: "  Work key " }, cookie);
    expect(await renamed.json()).toEqual({ passkey: { id, name: "Work key" } });
    expect((await sec("PATCH", `/passkeys/${id}`, { name: "" }, cookie)).status).toBe(400);

    const intruder = await passwordOnlyOwner();
    const ic = (await passwordSignIn(intruder)).cookie;
    expect((await sec("PATCH", `/passkeys/${id}`, { name: "x" }, ic)).status).toBe(404);
    expect(
      (await sec("DELETE", `/passkeys/${id}`, { password: intruder.password }, ic)).status,
    ).toBe(404);

    expect(
      (await sec("DELETE", `/passkeys/${id}`, { password: "wrong-password!" }, cookie)).status,
    ).toBe(400);
    const del = await sec("DELETE", `/passkeys/${id}`, { password: owner.password }, cookie);
    expect(await del.json()).toEqual({ removed: true, passwordOnly: true });
    expect(await db.select().from(twoFactorTable)).toHaveLength(0);
  });

  it("[AUTH-055] backup codes can be regenerated only while a factor exists; old codes stop working", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    expect((await sec("POST", "/backup-codes", { password: owner.password }, cookie)).status).toBe(
      409,
    );
    const { body } = await addPasskey(owner, cookie);
    const res = await sec("POST", "/backup-codes", { password: owner.password }, cookie);
    const { backupCodes } = (await res.json()) as { backupCodes: string[] };
    expect(backupCodes).toHaveLength(10);
    const p = await passwordSignIn(owner);
    const old = await authPost(
      "/two-factor/verify-backup-code",
      { code: body.backupCodes![0] },
      { cookie: p.cookie },
    );
    expect(old.status).toBe(401);
    const fresh = await authPost(
      "/two-factor/verify-backup-code",
      { code: backupCodes[0] },
      { cookie: p.cookie },
    );
    expect(fresh.status).toBe(200);
  });

  it("[AUTH-056] owner reset deletes every passkey", async () => {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    await addPasskey(owner, cookiesFrom(v, p.cookie));
    expect(await db.select().from(passkeyTable)).toHaveLength(1);
    await resetOwner({ password: randomPassword() }, { auth, db });
    expect(await db.select().from(passkeyTable)).toHaveLength(0);
    expect(await db.select().from(sessionTable)).toHaveLength(0);
  });

  /** A TOTP owner signed in with a code: the cookie holds the session only (the two_factor cookie is expired). */
  async function totpOwnerSession() {
    const owner = await createTestOwner(auth);
    const p = await passwordSignIn(owner);
    const v = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: p.cookie },
    );
    expect(v.status).toBe(200);
    return { owner, cookie: withoutTwoFactorCookie(cookiesFrom(v, p.cookie)) };
  }
  const withoutTwoFactorCookie = (cookie: string) =>
    cookie
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part && !/^[^=]*two_factor=/.test(part))
      .join("; ");
  const twoFactorRowOf = async (userId: string) =>
    (await db.select().from(twoFactorTable).where(eq(twoFactorTable.userId, userId)))[0];
  const flagOf = async (userId: string) =>
    (await db.select().from(userTable).where(eq(userTable.id, userId)))[0]!.twoFactorEnabled;

  it("[AUTH-047] account lockout: 10 failures lock every second factor for 15 minutes, even a correct one", async () => {
    const { owner, cookie } = await totpOwnerSession();
    const { cred } = await addPasskey(owner, cookie);
    const sessionsBefore = (await db.select().from(sessionTable)).length;

    // Two pending challenges x 5 failures (each from a fresh address, so neither IP budget nor the per-challenge
    // cap is what stops it).
    for (let round = 0; round < 2; round++) {
      const pending = await passwordSignIn(owner);
      for (let i = 0; i < 5; i++) {
        const res = await passkeyStep(pending.cookie, cred, { uv: false });
        expect(res.status).toBe(401);
      }
    }
    const row = await twoFactorRowOf(owner.id);
    expect(row!.failedVerificationCount).toBe(10);
    const lockedFor = row!.lockedUntil!.getTime() - Date.now();
    expect(lockedFor).toBeGreaterThan(14 * 60_000);
    expect(lockedFor).toBeLessThanOrEqual(15 * 60_000);

    // Locked: a correct passkey and a correct TOTP code are both refused with 429.
    const pending = await passwordSignIn(owner);
    const options = await authPost("/two-factor/passkey/options", {}, { cookie: pending.cookie });
    const json = (await options.json()) as { challenge: string; rpId: string };
    const locked = await authPost(
      "/two-factor/verify-passkey",
      { response: assertion(cred, json, { origin: BASE }) },
      { cookie: pending.cookie },
    );
    expect(locked.status).toBe(429);
    expect(((await locked.json()) as { error: { code: string } }).error.code).toBe("rate_limited");
    const viaTotp = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie: pending.cookie },
    );
    expect(viaTotp.status).toBe(429);
    expect(await db.select().from(sessionTable)).toHaveLength(sessionsBefore);
  });

  it("[AUTH-047] the totp IP budget also covers verify-passkey: the 6th verification from one address is 429", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const { cred } = await addPasskey(owner, cookie);
    const ip = randomIp();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      // A fresh pending challenge each time (from another address), so the per-challenge cap never applies.
      const pending = await passwordSignIn(owner);
      const options = await authPost("/two-factor/passkey/options", {}, { cookie: pending.cookie });
      const json = (await options.json()) as { challenge: string; rpId: string };
      const res = await authPost(
        "/two-factor/verify-passkey",
        { response: assertion(cred, json, { origin: BASE }) },
        { cookie: pending.cookie, ip },
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });

  it("[AUTH-063] an expired account lock starts a new count (Better Auth's behaviour), it does not re-lock at once", async () => {
    const { owner, cookie } = await totpOwnerSession();
    const { cred } = await addPasskey(owner, cookie);
    // The state 10 failures left behind, after the 15 minutes ran out.
    await db
      .update(twoFactorTable)
      .set({ failedVerificationCount: 10, lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(twoFactorTable.userId, owner.id));

    const pending = await passwordSignIn(owner);
    expect((await passkeyStep(pending.cookie, cred, { uv: false })).status).toBe(401);
    const row = await twoFactorRowOf(owner.id);
    expect(row!.failedVerificationCount).toBe(1);
    expect(row!.lockedUntil).toBeNull();

    const ok = await passkeyStep(pending.cookie, cred);
    expect(ok.status).toBe(200);
    expect((await twoFactorRowOf(owner.id))!.failedVerificationCount).toBe(0);
  });

  it("[AUTH-064] verify-totp and verify-backup-code need a pending challenge; a session cookie alone is refused", async () => {
    const { owner, cookie } = await totpOwnerSession();
    expect(cookie).not.toMatch(/two_factor=/);
    const sessionsBefore = (await db.select().from(sessionTable)).length;

    const viaTotp = await authPost(
      "/two-factor/verify-totp",
      { code: totp(owner.secret) },
      { cookie },
    );
    expect(viaTotp.status).toBe(401);
    const viaBackup = await authPost(
      "/two-factor/verify-backup-code",
      { code: owner.backupCodes[0] },
      { cookie },
    );
    expect(viaBackup.status).toBe(401);
    expect(await db.select().from(sessionTable)).toHaveLength(sessionsBefore);
    // The backup code was not spent by the refused call.
    const p = await passwordSignIn(owner);
    const spend = await authPost(
      "/two-factor/verify-backup-code",
      { code: owner.backupCodes[0] },
      { cookie: p.cookie },
    );
    expect(spend.status).toBe(200);

    // A started (unverified) authenticator cannot be activated through Better Auth's session mode, which would
    // skip the owner route's password re-entry.
    const plain = await passwordOnlyOwner();
    const s = await passwordSignIn(plain);
    const started = await sec("POST", "/totp/start", { password: plain.password }, s.cookie);
    const { totpURI } = (await started.json()) as { totpURI: string };
    const activate = await authPost(
      "/two-factor/verify-totp",
      { code: totp(secretFromUri(totpURI)) },
      { cookie: s.cookie },
    );
    expect(activate.status).toBe(401);
    expect((await twoFactorRowOf(plain.id))!.verified).toBe(false);
    expect(await flagOf(plain.id)).toBe(false);
  });

  it("[AUTH-065] change-password copies the second-factor marker only to its own rotated session", async () => {
    const { owner, cookie } = await totpOwnerSession();
    const api = auth.api as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const original = api.changePassword!;
    const strayId = `stray-${randomBytes(6).toString("hex")}`;
    // A password-only session that appears while the password changes (for example a racing sign-in).
    api.changePassword = async (...args: unknown[]) => {
      const res = await original(...args);
      await db.insert(sessionTable).values({
        id: strayId,
        token: `${strayId}-token`,
        userId: owner.id,
        expiresAt: new Date(Date.now() + 86_400_000),
        updatedAt: new Date(),
      });
      return res;
    };
    let changed: Response;
    try {
      changed = await call(
        "POST",
        "/api/admin/account/password",
        { currentPassword: owner.password, newPassword: randomPassword() },
        { cookie },
      );
    } finally {
      api.changePassword = original;
    }
    expect(changed.status).toBe(200);
    const rows = await db.select().from(sessionTable).where(eq(sessionTable.userId, owner.id));
    expect(rows.find((r) => r.id === strayId)!.secondFactor).toBeNull();
    expect(rows.filter((r) => r.id !== strayId).map((r) => r.secondFactor)).toEqual(["totp"]);
    expect((await me(cookiesFrom(changed, cookie))).status).toBe(200);
  });

  it("[AUTH-066] concurrent removal of the last two factors leaves a consistent password-only account", async () => {
    for (let round = 0; round < 3; round++) {
      const { owner, cookie } = await totpOwnerSession();
      const { body } = await addPasskey(owner, cookie);
      const [a, b] = await Promise.all([
        sec("DELETE", "/totp", { password: owner.password }, cookie),
        sec("DELETE", `/passkeys/${body.passkey.id}`, { password: owner.password }, cookie),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id))).toEqual(
        [],
      );
      // No factor left: no backup codes may survive, and the flag is off.
      expect(await twoFactorRowOf(owner.id)).toBeUndefined();
      expect(await flagOf(owner.id)).toBe(false);
    }
  });

  it("[AUTH-066] adding a passkey while the authenticator is removed keeps a second factor with backup codes", async () => {
    for (let round = 0; round < 3; round++) {
      const { owner, cookie } = await totpOwnerSession();
      const cred = newSoftCredential();
      const options = await sec("POST", "/passkeys/options", { password: owner.password }, cookie);
      const json = (await options.json()) as { challenge: string; rp: { id: string } };
      const [added, removed] = await Promise.all([
        sec(
          "POST",
          "/passkeys",
          { password: owner.password, response: attest(cred, json, { origin: BASE }) },
          cookie,
        ),
        sec("DELETE", "/totp", { password: owner.password }, cookie),
      ]);
      expect([added.status, removed.status]).toEqual([201, 200]);
      const row = await twoFactorRowOf(owner.id);
      expect(row).toBeDefined();
      expect(row!.verified).toBe(false);
      expect(await flagOf(owner.id)).toBe(true);
      // The surviving backup codes work: the old ones when the passkey came first, else the new ones.
      const fresh = ((await added.json()) as { backupCodes?: string[] }).backupCodes;
      const p = await passwordSignIn(owner);
      const code = fresh ? fresh[0] : owner.backupCodes[0];
      const bc = await authPost("/two-factor/verify-backup-code", { code }, { cookie: p.cookie });
      expect(bc.status).toBe(200);
    }
  });

  it("[AUTH-067] the passkey limit is enforced at insert time, not only when the options are issued", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const options = await sec("POST", "/passkeys/options", { password: owner.password }, cookie);
    expect(options.status).toBe(200);
    const json = (await options.json()) as { challenge: string; rp: { id: string } };
    // Ten passkeys arrive between the options and the registration (other tabs or requests).
    await db.insert(passkeyTable).values(
      Array.from({ length: 10 }, (_, i) => ({
        id: `pk-${i}`,
        userId: owner.id,
        credentialID: `cred-${owner.id}-${i}`,
        publicKey: "AA==",
        counter: 0,
        deviceType: "singleDevice",
        backedUp: false,
      })),
    );
    await db
      .update(sessionTable)
      .set({ secondFactor: "enrolment" })
      .where(eq(sessionTable.userId, owner.id));
    const res = await sec(
      "POST",
      "/passkeys",
      { password: owner.password, response: attest(newSoftCredential(), json, { origin: BASE }) },
      cookie,
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("passkey_limit");
    expect(
      await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id)),
    ).toHaveLength(10);
  });

  it("[AUTH-067] a duplicate credential id is 409 also when two registrations race", async () => {
    const cred = newSoftCredential();
    const owners = await Promise.all([passwordOnlyOwner(), passwordOnlyOwner()]);
    const prepared = await Promise.all(
      owners.map(async (owner) => {
        const { cookie } = await passwordSignIn(owner);
        const o = await sec("POST", "/passkeys/options", { password: owner.password }, cookie);
        const json = (await o.json()) as { challenge: string; rp: { id: string } };
        return { owner, cookie, response: attest(cred, json, { origin: BASE }) };
      }),
    );
    const results = await Promise.all(
      prepared.map(({ owner, cookie, response }) =>
        sec("POST", "/passkeys", { password: owner.password, response }, cookie),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(((await loser.json()) as { error: { code: string } }).error.code).toBe("passkey_exists");
    expect(await db.select().from(passkeyTable)).toHaveLength(1);
  });

  it("[AUTH-068] passkey signature counters above 2^31 are stored and verified (bigint column)", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const cred = newSoftCredential();
    cred.counter = 3_000_000_000;
    await addPasskey(owner, cookie, cred);
    const [stored] = await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id));
    expect(stored!.counter).toBe(3_000_000_000);

    const pending = await passwordSignIn(owner);
    const ok = await passkeyStep(pending.cookie, cred);
    expect(ok.status).toBe(200);
    const [row] = await db.select().from(passkeyTable).where(eq(passkeyTable.userId, owner.id));
    expect(row!.counter).toBe(3_000_000_001);
    expect(typeof row!.counter).toBe("number");
  });

  it("[AUTH-069] GET /api/admin/account reports twoFactorEnabled from the real factors", async () => {
    const owner = await passwordOnlyOwner();
    const { cookie } = await passwordSignIn(owner);
    const read = async () =>
      (
        (await (await call("GET", "/api/admin/account", undefined, { cookie })).json()) as {
          twoFactorEnabled: boolean;
        }
      ).twoFactorEnabled;
    expect(await read()).toBe(false);
    const { body } = await addPasskey(owner, cookie);
    expect(await read()).toBe(true);
    // The flag and the rows disagree: the rows win (fail closed towards "a factor exists").
    await db.update(userTable).set({ twoFactorEnabled: false }).where(eq(userTable.id, owner.id));
    expect(await read()).toBe(true);
    await sec("DELETE", `/passkeys/${body.passkey.id}`, { password: owner.password }, cookie);
    expect(await read()).toBe(false);
  });
});
