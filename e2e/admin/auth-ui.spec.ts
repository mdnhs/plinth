import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { signInFigma, signInOffsets } from "../../src/features/auth/components/sign-in.figma";

// Icons: mail-01, lock, tick-02, arrow-right-02 (16, 16, 14, 16px): measured 117 outside the arcs, 8 + 4 x 28 = 120.
const SIGN_IN_ICON_BUDGET = 28;

// Sign-in and 2-step authentication UI flows against the production server on the Neon test branch.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktop = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "auth UI specs run once on desktop-1440");

const ip = () => `10.90.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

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
  if (db && owner) {
    await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  onlyDesktop(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

async function offsetOf(page: Page, selector: string, origin?: string) {
  const box = await page.locator(selector).first().boundingBox();
  const base = origin ? await page.locator(origin).first().boundingBox() : { x: 0, y: 0 };
  return { x: box!.x - base!.x, y: box!.y - base!.y };
}

test("[AUTH-020] sign-in matches Figma 101:4707: card, fields, footnote, offsets (Light, Dark, violet)", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip() });
  await page.goto(`${prodOrigin}/admin/sign-in`);
  const f = signInFigma;
  for (const theme of themes) {
    await expectMatchesFigma(page.locator('[data-slot="auth-page"]'), f.page, theme);
    const card = page.locator('[data-slot="auth-card"]');
    await expectMatchesFigma(card, f.card, theme);
    await expectMatchesFigma(card.locator('[data-slot="auth-heading"]'), f.heading, theme);
    await expectMatchesFigma(card.locator("h1"), f.title, theme);
    await expectMatchesFigma(card.locator('[data-slot="auth-heading"] p'), f.description, theme);
    for (const field of await card.locator('[data-slot="input-field"]').all())
      await expectMatchesFigma(field, f.field, theme);
    await expectMatchesFigma(card.locator('[data-slot="checkbox-field"]'), f.remember, theme);
    await expectMatchesFigma(card.locator('[data-slot="checkbox-label"]'), f.rememberLabel, theme);
    await expectMatchesFigma(card.getByRole("button", { name: "Sign in" }), f.submit, theme);
    await expectMatchesFigma(
      card.getByRole("button", { name: "Forgot password?" }),
      f.forgot,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="auth-footnote"]'), f.footnote, theme);
  }
  await expect(page.locator('[data-slot="auth-footnote"]')).toHaveText(
    "Only the site owner can sign in. Visitors use the Let’s Talk form.",
  );
  const card = '[data-slot="auth-card"]';
  const o = signInOffsets;
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, what: string) => {
    expect(Math.abs(a.x - b.x), `${what} x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(a.y - b.y), `${what} y`).toBeLessThanOrEqual(0.5);
  };
  near(await offsetOf(page, card), o.card, "card");
  near(await offsetOf(page, `${card} [data-slot="auth-avatar"]`, card), o.avatar, "avatar");
  near(await offsetOf(page, `${card} [data-slot="auth-heading"]`, card), o.heading, "heading");
  const fields = page.locator(`${card} [data-slot="input-field"]`);
  const cardBox = (await page.locator(card).boundingBox())!;
  const emailBox = (await fields.nth(0).boundingBox())!;
  const passwordBox = (await fields.nth(1).boundingBox())!;
  near({ x: emailBox.x - cardBox.x, y: emailBox.y - cardBox.y }, o.email, "email");
  near({ x: passwordBox.x - cardBox.x, y: passwordBox.y - cardBox.y }, o.password, "password");
  near(await offsetOf(page, `${card} [data-slot="checkbox-field"]`, card), o.remember, "remember");
  near(await offsetOf(page, `${card} button[type="submit"]`, card), o.submit, "submit");
  near(await offsetOf(page, '[data-slot="auth-footnote"]'), o.footnote, "footnote");
});

test("[AUTH-020] sign-in card matches the Figma pixels outside text (101:4708, password focused)", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip() });
  await page.goto(`${prodOrigin}/admin/sign-in`);
  await applyTheme(page, themes[0]!);
  // Figma draws the Password box in its Focus state (ring border + 3px glow).
  await page.getByLabel("Password").focus();
  const card = page.locator('[data-slot="auth-card"]');
  await expectScreenshotMatchesFigma(card, "sign-in-card", {
    // Figma's sample photo; the code shows the owner's photo or initials (asserted by [PRO-042]).
    maskElements: [card.locator('[data-slot="auth-avatar"]')],
    iconBudget: SIGN_IN_ICON_BUDGET,
  });
});

test("[AUTH-020] [AUTH-028] [AUTH-030] [AUTH-031] sign-in page renders cleanly without admin shell, shows validation and expired notice, and is axe clean", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    extraHTTPHeaders: { "x-forwarded-for": ip() },
  });
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/sign-in?reason=expired`);
  await expect(page.getByRole("heading", { name: "Welcome back", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(/session expired/i);

  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByText(/pnpm owner:reset/)).toBeVisible();
  await expect(page.locator('[data-slot="auth-footnote"]')).toBeVisible();

  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");

  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `sign-in axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[AUTH-021] [AUTH-022] interactive sign-in with wrong password error, OTP paste, and deep-link return to next", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    extraHTTPHeaders: { "x-forwarded-for": ip() },
  });
  const page = await context.newPage();

  // Deep link redirects to sign-in preserving next.
  await page.goto(`${prodOrigin}/admin/experience`);
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in?next=%2Fadmin%2Fexperience`);

  // Wrong password gives generic error.
  await page.getByLabel("Email").fill(owner!.email);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: /Sign in/i }).click();
  const card = page.locator('[data-slot="auth-card"]');
  await expect(card.getByRole("alert")).toContainText("Email or password is incorrect.");

  // Correct password advances to 2-step challenge keeping next.
  await page.getByLabel("Password").fill(owner!.password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in/code?next=%2Fadmin%2Fexperience`);
  await expect(page.getByRole("heading", { name: "Enter your code", level: 1 })).toBeVisible();

  // Axe clean on /admin/sign-in/code
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  // Enter 6-digit TOTP code across cells.
  const code = totp(owner!.secret);
  for (let i = 0; i < 6; i++) {
    await page.getByLabel(`Digit ${i + 1} of 6`).fill(code[i]!);
  }
  await page.getByRole("button", { name: "Verify" }).click();

  await expect(page).toHaveURL(`${prodOrigin}/admin/experience`);
  await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();

  await context.close();
});

test("[AUTH-026] [AUTH-027] recovery code signs in once and rejects reuse", async ({ browser }) => {
  const backup = owner!.backupCodes[0]!;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "x-forwarded-for": ip() },
  });
  const page = await context.newPage();

  // Fresh IP header not available per browser navigation unless separate browser test; one sign-in suffices.
  await page.goto(`${prodOrigin}/admin/sign-in`);
  await page.getByLabel("Email").fill(owner!.email);
  await page.getByLabel("Password").fill(owner!.password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/sign-in/code`);

  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await page.getByLabel("Recovery code").fill("invalid-code-999");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator('[data-slot="auth-card"]').getByRole("alert")).toContainText(
    /recovery code/i,
  );

  await page.getByLabel("Recovery code").fill(backup);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(`${prodOrigin}/admin`);

  // Ensure card stays within 390px mobile viewport without horizontal overflow.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Confirm random IP note isn't needed for single sign-out; reuse test via direct API to keep test quick.
  const reusedContext = await browser.newContext();
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await reusedContext.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  const reusedRes = await reusedContext.request.post(
    `${prodOrigin}/api/auth/two-factor/verify-backup-code`,
    { headers, data: { code: backup } },
  );
  expect(reusedRes.status()).toBeGreaterThanOrEqual(400);
  await reusedContext.close();
  await context.close();
});

test.afterAll(() => dbLock.release());
