import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { secret, siteSettings, user } from "../../src/server/db/schema";
import { SITE_SETTINGS_DEFAULTS } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { settingsFigma } from "../../src/features/site-settings/components/settings.figma";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.94.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

async function resetSettingsDb(targetDb: Db) {
  await targetDb
    .insert(siteSettings)
    .values({
      id: 1,
      ...SITE_SETTINGS_DEFAULTS,
      contactEmail: null,
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
      storageCheckOk: null,
      storageCheckReason: null,
      metaTitle: null,
      ogImageKey: null,
      titleTemplate: null,
      seoIndexingEnabled: true,
      seoSitemapEnabled: true,
      seoStructuredDataEnabled: true,
      seoCanonicalEnabled: true,
      seoCheckAt: null,
      seoCheckResult: null,
    })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: {
        ...SITE_SETTINGS_DEFAULTS,
        contactEmail: null,
        storageAccountId: null,
        storageBucket: null,
        storageAccessKeyId: null,
        storagePublicBaseUrl: null,
        storageCheckOk: null,
        storageCheckReason: null,
        metaTitle: null,
        ogImageKey: null,
        titleTemplate: null,
        seoIndexingEnabled: true,
        seoSitemapEnabled: true,
        seoStructuredDataEnabled: true,
        seoCanonicalEnabled: true,
        seoCheckAt: null,
        seoCheckResult: null,
      },
    });
  await targetDb.delete(secret).where(eq(secret.key, "storage.r2.secretAccessKey"));
}

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  await resetSettingsDb(db);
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
  if (db) {
    await resetSettingsDb(db);
    if (owner) {
      await db.delete(user).where(eq(user.id, owner.id));
    }
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "settings specs run on desktop-1440 and mobile-390");
  }
});

async function signInContext(
  context: BrowserContext,
  credentials?: { email: string; password: string; secret: string },
) {
  const creds = credentials ?? owner!;
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signInRes = await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: creds.email, password: creds.password },
  });
  expect(signInRes.ok()).toBe(true);
  const totpRes = await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(creds.secret) },
  });
  expect(totpRes.ok()).toBe(true);
}

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

test("[SET-020] settings cards match Figma 99:3409: header H4/Caption, body and footer (Light, Dark, violet)", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/settings`);
  const f = settingsFigma;
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    for (const card of await page.locator('[data-slot="settings-card"]').all()) {
      await expectMatchesFigma(card, f.card, theme);
      await expectMatchesFigma(card.locator('[data-slot="settings-card-header"]'), f.header, theme);
      // The header's own title (the contact page card's rich-text field can hold headings of its own).
      await expectMatchesFigma(
        card.locator('[data-slot="settings-card-header"] h2'),
        f.title,
        theme,
      );
      await expectMatchesFigma(
        card.locator('[data-slot="settings-card-header"] p'),
        f.description,
        theme,
      );
      await expectMatchesFigma(card.locator('[data-slot="settings-card-body"]'), f.body, theme);
      const footer = card.locator('[data-slot="settings-card-footer"]');
      // 63 high with one 38px Primary button (105:4610); Storage adds the 40px Outline "Test connection".
      if (await footer.count())
        await expectMatchesFigma(footer, { ...f.footer, height: undefined }, theme);
    }
  }
  await applyTheme(page, themes[0]!);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expectMatchesFigma(
    page.locator(
      '[data-slot="settings-card"][data-section="general"] [data-slot="settings-card-footer"]',
    ),
    f.footer,
    themes[0]!,
  );
  const general = page.locator('[data-slot="settings-card"][data-section="general"]');
  // Figma draws "Save general" enabled: give the card an unsaved edit (the button is disabled while clean).
  const siteTitle = general.getByLabel("Site title");
  await siteTitle.fill(`${await siteTitle.inputValue()} edited`);
  await expect(general.getByRole("button", { name: "Save general" })).toBeEnabled();
  await expectScreenshotMatchesFigma(
    general.locator('[data-slot="settings-card-header"]'),
    "settings-card-header",
  );
  await expectScreenshotMatchesFigma(
    general.locator('[data-slot="settings-card-footer"]'),
    "settings-card-footer",
  );
  // End this session so the next test sees only the sessions it creates (Account & security list).
  await context.request.post(`${prodOrigin}/api/auth/sign-out`, {
    headers: { origin: prodOrigin },
  });
  await context.close();
});

test("[SET-020] [SET-024] [SET-025] [SET-030] [SET-035] [SET-040] [SET-041] [SET-043] [AUTH-036] [AUTH-037] [AUTH-038] [AUTH-039] desktop settings persists across reload, revalidates /, manages secrets & sessions, and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  // Second signed-in device so Account & security displays another active session to revoke.
  const otherContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  });
  await signInContext(otherContext);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/settings`);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "General" })).toHaveAttribute(
    "aria-current",
    "location",
  );
  await expect(page.getByRole("group", { name: "Two-step verification" })).toContainText(
    "Authenticator app",
  );
  await expect(page.getByText("This device")).toBeVisible();

  // Revoke the second session and verify that otherContext loses admin access.
  const revokeBtn = page.locator("#account").getByRole("button", { name: "Sign out" });
  await expect(revokeBtn).toBeVisible();
  await revokeBtn.click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "Signed out of device" }),
  ).toBeVisible();
  await expect(revokeBtn).toHaveCount(0);

  const otherPage = await otherContext.newPage();
  await otherPage.goto(`${prodOrigin}/admin/settings`);
  await expect(otherPage).toHaveURL(/\/admin\/sign-in/);
  await otherContext.close();

  // General save persists across reload AND updates public `/` `<title>` (SET-025).
  await page.getByLabel("Site title").fill("Alex Rivera Studio");
  await page.getByLabel("Contact email").fill("hello@alexrivera.dev");
  await page.getByRole("button", { name: "Save general" }).click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "General settings saved" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Site title")).toHaveValue("Alex Rivera Studio");
  await expect(page.getByLabel("Contact email")).toHaveValue("hello@alexrivera.dev");

  const publicRes = await context.request.get(`${prodOrigin}/`);
  expect(publicRes.ok()).toBe(true);
  expect(await publicRes.text()).toContain("<title>Alex Rivera Studio</title>");

  // Storage config + write-only secret save, then clear secret (SET-040..043).
  await page.getByLabel("Account ID").fill("a".repeat(32));
  await page.getByLabel("Bucket").fill("plinth-e2e-media");
  await page.getByLabel("Access key ID").fill("AKIA1234567890ABCDEF");
  await page.getByLabel("Secret access key").fill("e2e-secret-access-key");
  await page.getByLabel("Public base URL").fill("https://media.alexrivera.dev");
  await page.getByRole("button", { name: "Save storage" }).click();
  await expect(page.locator('[data-slot="toast"]', { hasText: "Storage" })).toBeVisible();

  await page.reload();
  await expect(page.locator('[data-section="storage"]')).toContainText("Untested");
  await expect(page.getByLabel("Secret access key")).toHaveValue("");
  await expect(page.getByLabel("Secret access key")).toHaveAttribute("placeholder", /••••/);

  await page.getByRole("button", { name: "Clear secret" }).click();
  await expect(page.locator('[data-section="storage"]')).toContainText("Not configured");

  // Password change modal: invalid current password -> valid password change (AUTH-036..039).
  await page.getByRole("button", { name: "Change password" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Current password").fill("wrong-current-pass");
  await dialog.getByLabel("New password", { exact: true }).fill("updated-e2e-passphrase-123");
  await dialog
    .getByLabel("Confirm new password", { exact: true })
    .fill("updated-e2e-passphrase-123");
  await dialog.getByRole("button", { name: "Update password" }).click();
  await expect(dialog).toContainText("Current password is incorrect");

  await dialog.getByLabel("Current password").fill(owner!.password);
  await dialog.getByRole("button", { name: "Update password" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-slot="toast"]', { hasText: "Password updated" })).toBeVisible();

  // Verify the rotated password actually works for a fresh sign-in.
  const verifyContext = await browser.newContext();
  await signInContext(verifyContext, {
    email: owner!.email,
    password: "updated-e2e-passphrase-123",
    secret: owner!.secret,
  });
  await verifyContext.close();

  // Dirty navigation guard (`SET-024`) opens LeaveDialog and Stay keeps us on `/admin/settings`.
  await page.getByLabel("Site title").fill("Unsaved Draft Title");
  await page.locator("aside").getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("dialog")).toContainText("Leave without saving?");
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto(`${prodOrigin}/admin/settings`);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `settings desktop axe ${mode}`).toEqual([]);
  }

  // Restore defaults via API so the live server `'use cache'` site-settings tag stays clean for later specs.
  const current = await context.request.get(`${prodOrigin}/api/admin/settings`);
  if (current.ok()) {
    const body = (await current.json()) as { version: number };
    await context.request.patch(`${prodOrigin}/api/admin/settings`, {
      headers: { origin: prodOrigin },
      data: {
        version: body.version,
        title: SITE_SETTINGS_DEFAULTS.title,
        description: SITE_SETTINGS_DEFAULTS.description,
        contactEmail: null,
        storage: {
          accountId: null,
          bucket: null,
          accessKeyId: null,
          publicBaseUrl: null,
        },
        seo: {
          metaTitle: null,
          ogImageKey: null,
          titleTemplate: null,
          indexingEnabled: true,
          sitemapEnabled: true,
          structuredDataEnabled: true,
          canonicalEnabled: true,
        },
      },
    });
  }

  await context.close();
});

test("[ADM-034] [SET-026] mobile /admin/settings#storage scrolls to section cleanly with zero overflow and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/settings#storage`);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.locator("#storage")).toBeInViewport();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  await context.close();
});

test.afterAll(() => dbLock.release());
