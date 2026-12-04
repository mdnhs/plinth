import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import {
  cookiesFrom,
  createTestOwner,
  totp,
  type TestOwner,
} from "../../src/features/auth/testing/owner";
import { readSiteSettings } from "../../src/features/site-settings/server/queries";
import { createDb, type Db } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Admin foundation checks against the built production server on the Neon test branch.
// Runs once on desktop-1440 (viewport-independent redirects, headers, theme and skip link).
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "admin foundation checks run once");

const darkToken = /\sclass="(?:[^"]*\s)?dark(?:\s[^"]*)?"/;
const ip = () => `10.88.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
let api: APIRequestContext | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  owner = await createTestOwner(auth);
  api = await playwrightRequest.newContext({ baseURL: prodOrigin });
});

test.afterAll(async () => {
  if (db && owner) {
    await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await api?.dispose();
});

test.beforeEach(async ({}, testInfo) => {
  onlyOnce(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

function locationPath(header: string | undefined): string {
  expect(header).toBeDefined();
  const url = new URL(header!, prodOrigin);
  return `${url.pathname}${url.search}`;
}

test("[ADM-001] [ADM-003] admin routes send X-Robots-Tag and noindex meta", async ({ request }) => {
  for (const path of ["/admin", "/admin/sign-in", "/admin/sign-in/code"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
  }
  const signInRes = await request.get("/admin/sign-in");
  expect(signInRes.status()).toBe(200);
  const html = await signInRes.text();
  expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
});

test("[ADM-004] signed-out /admin redirects to /admin/sign-in with next and renders no protected HTML", async ({
  request,
}) => {
  const res = await request.get("/admin", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(locationPath(res.headers()["location"])).toBe("/admin/sign-in?next=%2Fadmin");

  const withQuery = await request.get("/admin/settings?tab=seo", { maxRedirects: 0 });
  expect(withQuery.status()).toBe(307);
  expect(locationPath(withQuery.headers()["location"])).toBe(
    "/admin/sign-in?next=%2Fadmin%2Fsettings%3Ftab%3Dseo",
  );
  const body = await withQuery.text();
  expect(body).not.toContain("Overview");
});

test("[ADM-005] two-step-pending redirects to /admin/sign-in/code, and signed-out code page goes to sign-in", async ({
  request,
}) => {
  const codeSignedOut = await request.get("/admin/sign-in/code", { maxRedirects: 0 });
  expect(codeSignedOut.status()).toBe(307);
  expect(locationPath(codeSignedOut.headers()["location"])).toBe("/admin/sign-in");

  const signInRes = await api!.post("/api/auth/sign-in/email", {
    headers: { origin: prodOrigin, "x-forwarded-for": ip() },
    data: { email: owner!.email, password: owner!.password },
  });
  expect(signInRes.status()).toBe(200);
  const pendingCookie = cookiesFrom(
    new Headers(signInRes.headersArray().map((h): [string, string] => [h.name, h.value])),
  );

  const pendingOnAdmin = await request.get("/admin", {
    headers: { cookie: pendingCookie },
    maxRedirects: 0,
  });
  expect(pendingOnAdmin.status()).toBe(307);
  expect(locationPath(pendingOnAdmin.headers()["location"])).toBe(
    "/admin/sign-in/code?next=%2Fadmin",
  );

  const pendingOnCode = await request.get("/admin/sign-in/code", {
    headers: { cookie: pendingCookie },
    maxRedirects: 0,
  });
  expect(pendingOnCode.status()).toBe(200);
});

test("[ADM-006] signed-in owner on sign-in or code page redirects to safe next or /admin", async ({
  request,
}) => {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signInRes = await api!.post("/api/auth/sign-in/email", {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  expect(signInRes.status()).toBe(200);
  let sessionCookie = cookiesFrom(
    new Headers(signInRes.headersArray().map((h): [string, string] => [h.name, h.value])),
  );
  const verifyRes = await api!.post("/api/auth/two-factor/verify-totp", {
    headers: { ...headers, cookie: sessionCookie },
    data: { code: totp(owner!.secret) },
  });
  expect(verifyRes.status()).toBe(200);
  sessionCookie = cookiesFrom(
    new Headers(verifyRes.headersArray().map((h): [string, string] => [h.name, h.value])),
    sessionCookie,
  );

  const onSignIn = await request.get("/admin/sign-in", {
    headers: { cookie: sessionCookie },
    maxRedirects: 0,
  });
  expect(onSignIn.status()).toBe(307);
  expect(locationPath(onSignIn.headers()["location"])).toBe("/admin");

  const onSignInEvil = await request.get("/admin/sign-in?next=//evil.example", {
    headers: { cookie: sessionCookie },
    maxRedirects: 0,
  });
  expect(onSignInEvil.status()).toBe(307);
  expect(locationPath(onSignInEvil.headers()["location"])).toBe("/admin");

  const onCodeWithNext = await request.get("/admin/sign-in/code?next=%2Fadmin%2Fseo", {
    headers: { cookie: sessionCookie },
    maxRedirects: 0,
  });
  expect(onCodeWithNext.status()).toBe(307);
  expect(locationPath(onCodeWithNext.headers()["location"])).toBe("/admin/seo");
});

test("[ADM-002] admin uses cookie overrides when present, else falls back to saved site theme", async ({
  request,
}) => {
  const darkRes = await request.get("/admin/sign-in", {
    headers: { cookie: "plinth-mode=dark; plinth-accent=rose" },
  });
  expect(darkRes.status()).toBe(200);
  const darkTag = (await darkRes.text()).match(/<html\b[^>]*>/i)?.[0] ?? "";
  expect(darkTag).toMatch(darkToken);
  expect(darkTag).toContain('data-accent="rose"');

  const lightRes = await request.get("/admin/sign-in", {
    headers: { cookie: "plinth-mode=light; plinth-accent=blue" },
  });
  expect(lightRes.status()).toBe(200);
  const lightTag = (await lightRes.text()).match(/<html\b[^>]*>/i)?.[0] ?? "";
  expect(lightTag).not.toMatch(darkToken);
  expect(lightTag).toContain('data-accent="blue"');

  const saved = await readSiteSettings(db!);
  const fallbackRes = await request.get("/admin/sign-in");
  expect(fallbackRes.status()).toBe(200);
  const fallbackTag = (await fallbackRes.text()).match(/<html\b[^>]*>/i)?.[0] ?? "";
  expect(fallbackTag).toContain(`data-accent="${saved.accent}"`);
  if (saved.mode === "dark") expect(fallbackTag).toMatch(darkToken);
  else expect(fallbackTag).not.toMatch(darkToken);
});

test("[ADM-070] skip link is first focusable and moves focus to main", async ({ browser }) => {
  const context = await browser.newContext();
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signInRes = await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  expect(signInRes.status()).toBe(200);
  const verifyRes = await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
  expect(verifyRes.status()).toBe(200);

  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin`);
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to content" });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await context.close();
});

test.afterAll(() => dbLock.release());
