import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { passkey, user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Passkey as the second step, end to end with Chromium's virtual authenticator (CDP WebAuthn domain): add a
// passkey in Settings, sign out, sign in with the password, choose the passkey, reach the admin, then remove it
// (AUTH-062). Production server on the Neon test branch.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
const ip = () => `10.91.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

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
});

test.afterAll(async () => {
  if (db && owner) await db.delete(user).where(eq(user.id, owner.id));
  await closeDb?.();
});
// Last afterAll: free the shared database for the other workers (a held session lock otherwise lasts until this
// worker process exits, and every other database spec times out waiting for it).
test.afterAll(() => dbLock.release());

test.beforeEach(async ({}, testInfo: TestInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "passkey flow runs once on desktop-1440");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

async function virtualAuthenticator(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

async function passwordStep(page: Page) {
  await page.goto(`${prodOrigin}/admin/sign-in`);
  await page.getByLabel("Email").fill(owner!.email);
  await page.getByLabel("Password").fill(owner!.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in/code`);
}

test("[AUTH-062] [AUTH-061] add a passkey, sign out, password then passkey reaches the admin, then remove it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    extraHTTPHeaders: { "x-forwarded-for": ip() },
  });
  const page = await context.newPage();
  await virtualAuthenticator(context, page);

  // Sign in with password + TOTP (the owner starts with the authenticator app).
  await passwordStep(page);
  const code = totp(owner!.secret);
  for (let i = 0; i < 6; i++) await page.getByLabel(`Digit ${i + 1} of 6`).fill(code[i]!);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin`);

  // Add a passkey in Settings > Account & security.
  await page.goto(`${prodOrigin}/admin/settings#account`);
  const factors = page.getByRole("group", { name: "Two-step verification" });
  await factors.getByRole("button", { name: "Add passkey" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Password").fill(owner!.password);
  await dialog.getByLabel("Passkey name").fill("Virtual key");
  await axeClean(page);
  await dialog.getByRole("button", { name: "Add passkey" }).click();
  await expect(page.locator('[data-slot="toast"]', { hasText: "Passkey added" })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(factors).toContainText("Virtual key");
  await expect(factors).toContainText("Last used never");
  expect(await db!.select().from(passkey).where(eq(passkey.userId, owner!.id))).toHaveLength(1);

  // Sign out, then password and the passkey.
  const out = await page.request.post(`${prodOrigin}/api/auth/sign-out`, {
    headers: { origin: prodOrigin },
    data: {},
  });
  expect(out.ok()).toBe(true);
  await passwordStep(page);
  await expect(page.getByRole("group", { name: "6-digit verification code" })).toBeVisible();
  await page.getByRole("button", { name: "Use a passkey" }).click();
  await expect(page.getByRole("heading", { name: "Use your passkey" })).toBeVisible();
  await axeClean(page);
  await page.getByRole("button", { name: "Use a passkey" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin`);
  const me = await page.request.get(`${prodOrigin}/api/admin/me`);
  expect(me.status()).toBe(200);

  // Remove the passkey (password + confirm); the authenticator app stays, so no password-only warning.
  await page.goto(`${prodOrigin}/admin/settings#account`);
  await expect(factors).toContainText(/Last used (just now|\d+ min ago)/);
  await factors.getByRole("button", { name: "Remove Virtual key" }).click();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByLabel("Password").fill(owner!.password);
  await axeClean(page);
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator('[data-slot="toast"]', { hasText: "Passkey removed" })).toBeVisible();
  await expect(factors).not.toContainText("Virtual key");
  expect(await db!.select().from(passkey).where(eq(passkey.userId, owner!.id))).toHaveLength(0);
  await context.close();
});
