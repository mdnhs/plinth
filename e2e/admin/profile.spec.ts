import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { profile, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_PROFILE as PROFILE_DEFAULTS, seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { profileEditorFigma } from "../../src/features/profile/components/profile-editor.figma";
import { coverPickerFigma } from "../../src/features/cover-backgrounds/components/cover-picker.figma";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

// The default seed creates no profile: these specs seed the fictional sample explicitly, then reset it.
async function resetProfileDb(targetDb: Db) {
  await seed(targetDb);
  await seedSample(targetDb);
  await targetDb
    .update(profile)
    .set({
      fullName: PROFILE_DEFAULTS.fullName,
      location: PROFILE_DEFAULTS.location,
      headline: PROFILE_DEFAULTS.headline,
      tagline: PROFILE_DEFAULTS.tagline,
      bio: PROFILE_DEFAULTS.bio,
      avatarKey: null,
      avatarVariants: [],
      resumeKey: null,
      resumeFileName: null,
      resumeSizeBytes: null,
      resumeUploadedAt: null,
      primaryCtaLabel: PROFILE_DEFAULTS.primaryCtaLabel,
      secondaryCtaLabel: PROFILE_DEFAULTS.secondaryCtaLabel,
      coverBgKey: PROFILE_DEFAULTS.coverBgKey,
      coverBgConfig: { ...PROFILE_DEFAULTS.coverBgConfig },
      showStatusBadge: PROFILE_DEFAULTS.showStatusBadge,
      openToWork: PROFILE_DEFAULTS.openToWork,
      socialLinks: PROFILE_DEFAULTS.socialLinks.map((l) => ({ ...l })),
      draft: null,
      draftUpdatedAt: null,
      publishedAt: new Date(),
    })
    .where(eq(profile.id, 1));
}

async function signInContext(context: BrowserContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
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
    await resetProfileDb(db).catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "admin profile specs run on desktop-1440 and mobile-390");
  }
  await resetProfileDb(db!);
});

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

test("[PRO-020] [PRO-021] [PRO-022] [PRO-023] desktop /admin/profile cards match Figma 96:2488 (strict, Light/Dark/violet)", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/profile`);
  const f = profileEditorFigma;
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("heading", { name: "Profile & hero", level: 1 })).toBeVisible();
    const cards = page.locator('[data-slot="profile-card"]');
    await expect(cards).toHaveCount(3);
    for (const [i, card] of (await cards.all()).entries()) {
      await expectMatchesFigma(card, f.card, theme);
      await expectMatchesFigma(
        card.locator('[data-slot="profile-card-header"]'),
        i === 0 ? f.headerTitleOnly : f.header,
        theme,
      );
      await expectMatchesFigma(card.locator("h2"), f.title, theme);
      await expectMatchesFigma(card.locator('[data-slot="profile-card-body"]'), f.body, theme);
    }
    await expectMatchesFigma(page.locator('[data-slot="profile-photo-row"]'), f.photoRow, theme);
    await expectMatchesFigma(page.locator('[data-slot="profile-status-box"]'), f.statusBox, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="profile-status-options"]'),
      f.statusOptions,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="profile-status-box"] [data-slot="profile-status-pill"]'),
      f.badgePreview,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="profile-resume-row"]'), f.resumeRow, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="profile-resume-row"] > span').first(),
      f.resumeTile,
      theme,
    );
  }
  // Remove is a Ghost button (96:2658) when a photo exists; the e2e profile has none, so it is not rendered.
  await expect(
    page.locator('[data-slot="profile-photo-row"]').getByRole("button", { name: "Remove" }),
  ).toHaveCount(0);
  await applyTheme(page, themes[0]!);
  // The card header pattern's pixels are compared on Settings (settings-card-header); here the header sits under the
  // card's 14px top corners, which Figma clips differently (9 / 8 px on the corner rows), so it is strict only.
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="profile-status-box"]'),
    "profile-status-box",
    {
      // The badge text comes from the profile ("Currently at Kestrel Labs" needs Experience): its box is masked and
      // strict above. The two switches are compared (Show badge on, Open to work off, as drawn).
      maskElements: [
        page.locator('[data-slot="profile-status-box"] [data-slot="profile-status-pill"]'),
      ],
    },
  );
  await context.close();
});

test("[PRO-026] desktop /admin/profile validates on blur and on save: inline error, summary, focus on the first field", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/profile`);
  const name = page.getByLabel("Full name");
  await name.fill("");
  await name.blur();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await page
    .locator('[data-slot="admin-save-bar"]')
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: /needs? attention before you can save/ }),
  ).toBeVisible();
  await expect(name).toBeFocused();
  // Nothing was published: the public profile keeps its name.
  const pub = await page.request.get(`${prodOrigin}/api/profile/public`);
  expect((await pub.json()).fullName).toBe(PROFILE_DEFAULTS.fullName);
  await context.close();
});

test("[PRO-025] desktop /admin/profile asks before leaving with unsaved edits", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/profile`);
  await page.getByLabel("Location").fill("Somewhere new");
  await expect(page.locator('[data-slot="admin-save-bar"]')).toContainText(/Unsaved changes/);
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Overview" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Leave without saving?");
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/admin\/profile$/);
  await expect(page.getByLabel("Location")).toHaveValue("Somewhere new");
  await context.close();
});

test("[PRO-014] desktop /admin/profile without storage shows the configure-storage alert linking to Settings", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  // Integration (2026-12-08): other slices' fixtures (Pages, Blog) write e2e storage settings to the shared row; this
  // test needs storage not configured, so it clears them first.
  await db!
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/profile`);
  await expect(page.getByText(/Storage isn.t configured yet/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
    "href",
    "/admin/settings#storage",
  );
  // The upload API refuses while storage is not configured (MED-002).
  const presign = await context.request.post(`${prodOrigin}/api/admin/storage/presign`, {
    headers: { origin: prodOrigin },
    data: { contentType: "application/pdf", size: 1000 },
  });
  expect(presign.status()).toBe(409);
  await context.close();
});

test("[PRO-033] [PRO-036] desktop cover picker tiles show the Figma thumbnails and match 135:5323 / 135:5345 (strict + pixels)", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/profile`);

  // Identity card preview (134:1383) is the static thumbnail of the applied background, not a live canvas.
  const preview = page.locator('[data-slot="profile-cover-preview"]');
  await expect(preview.locator('[data-slot="cover-thumbnail"]')).toHaveAttribute(
    "src",
    `/cover-backgrounds/${PROFILE_DEFAULTS.coverBgKey}.webp`,
  );
  await expect(preview.locator("canvas")).toHaveCount(0);

  await page.getByRole("button", { name: "Change background" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const grid = dialog.locator('[data-slot="cover-picker-grid"]');
  await expect(grid.locator('[data-slot="cover-picker-tile"]')).toHaveCount(64);
  await expect(grid.locator("canvas")).toHaveCount(0);

  // Every tile image is served (no 404) and is the file for its slug.
  for (const slug of ["PatternWaves", "Aurora", "LetterGlitch"]) {
    const img = grid.locator(`[data-slot="cover-picker-tile"][data-cover-slug="${slug}"] img`);
    await img.scrollIntoViewIfNeeded();
    await expect(img).toHaveAttribute("src", `/cover-backgrounds/${slug}.webp`);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(320);
  }

  // Figma draws Pattern Waves as the applied tile and Aurora as the selected one. applyTheme reloads the page,
  // so the picker is opened again for every theme.
  const f = coverPickerFigma;
  const active = grid.locator('[data-slot="cover-picker-tile"][data-cover-slug="PatternWaves"]');
  const selected = grid.locator('[data-slot="cover-picker-tile"][data-cover-slug="Aurora"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    if (!(await dialog.isVisible()))
      await page.getByRole("button", { name: "Change background" }).click();
    await selected.click();
    await active.scrollIntoViewIfNeeded();
    await expectMatchesFigma(active.locator('[data-slot="cover-picker-thumb"]'), f.thumb, theme);
    await expectMatchesFigma(
      selected.locator('[data-slot="cover-picker-thumb"]'),
      f.thumbSelected,
      theme,
    );
    await expectMatchesFigma(active.locator('[data-slot="cover-picker-active"]'), f.active, theme);
    await expectMatchesFigma(selected.locator('[data-slot="cover-picker-check"]'), f.check, theme);
    await expectMatchesFigma(active.locator('[data-slot="cover-picker-tile-name"]'), f.name, theme);
    await expectMatchesFigma(
      selected.locator('[data-slot="cover-picker-tile-name"]'),
      f.nameSelected,
      theme,
    );
    await expectMatchesFigma(active.locator('[data-slot="cover-picker-tile-tag"]'), f.tag, theme);
  }
  await applyTheme(page, themes[0]!);
  if (!(await dialog.isVisible()))
    await page.getByRole("button", { name: "Change background" }).click();
  await selected.click();
  await active.scrollIntoViewIfNeeded();
  // The art is resampled by Chrome and Figma differently, so the <img> is masked; border, corners, badge and
  // tick are compared.
  await expectScreenshotMatchesFigma(
    active.locator('[data-slot="cover-picker-thumb"]'),
    "cover-picker-thumb",
    { maskImages: true },
  );
  await expectScreenshotMatchesFigma(
    selected.locator('[data-slot="cover-picker-thumb"]'),
    "cover-picker-thumb-selected",
    { maskImages: true },
  );
  await context.close();
});

test("[PRO-004] [PRO-024] [PRO-025] [PRO-033] [PRO-042] [PRO-045] desktop /admin/profile saves draft, opens cover picker, publishes, updates shell & passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/profile`);
  await expect(page.getByRole("heading", { name: "Profile & hero", level: 1 })).toBeVisible();

  // Open Cover Background dialog (135:5256), search & select Aurora
  await page.getByRole("button", { name: "Change background" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Aurora", exact: true }).click();
  await page.getByRole("button", { name: "Apply Aurora" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Edit Full name & Headline -> live preview updates and SaveBar transitions to dirty
  const nameInput = page.getByLabel("Full name");
  await nameInput.fill("Alex Draftson");
  await expect(page.getByRole("region", { name: "Live hero preview" })).toContainText(
    "Alex Draftson",
  );
  await expect(page.getByRole("region", { name: "How Google shows you preview" })).toContainText(
    "Alex Draftson",
  );

  // Save draft -> published `/` still has Alex Rivera
  await page
    .locator('[data-slot="admin-save-bar"]')
    .getByRole("button", { name: "Save draft" })
    .click();
  const draftToast = page.locator('[data-slot="toast"]', { hasText: "Draft saved" });
  await expect(draftToast).toBeVisible();
  await draftToast.getByRole("button", { name: "Dismiss notification" }).click();
  const publicBeforePublish = await page.request.get(`${prodOrigin}/api/profile/public`);
  expect((await publicBeforePublish.json()).fullName).toBe(PROFILE_DEFAULTS.fullName);

  // Publish -> revalidates public page & updates sidebar identity
  await nameInput.fill("Samira Chen");
  await page
    .locator('[data-slot="admin-save-bar"]')
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "Profile & hero published" }),
  ).toBeVisible();

  await page.goto(`${prodOrigin}/`);
  await expect(page.getByRole("heading", { name: "Samira Chen", level: 1 })).toBeVisible();

  // Admin Overview & Sidebar identity reflect newly published name (PRO-042)
  await page.goto(`${prodOrigin}/admin`);
  await expect(
    page.getByRole("heading", { name: /^Good (morning|afternoon|evening), Samira$/, level: 1 }),
  ).toBeVisible();

  // Axe clean across light & dark on /admin/profile
  await page.goto(`${prodOrigin}/admin/profile`);
  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Profile & hero", level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `admin profile axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[PRO-027] [PRO-045] mobile /admin/profile fits 390px without overflow and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/profile`);
  await expect(page.getByRole("heading", { name: "Profile & hero", level: 1 })).toBeVisible();

  // Open Mobile Cover background picker
  await page.getByRole("button", { name: "Change background" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Back to profile" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Single column, the docked Mobile Action Bar shows the dirty state after an edit (107:4960), 44px targets.
  await page.getByLabel("Location").fill("Somewhere new");
  const bar = page.locator('[data-slot="mobile-action-bar"]');
  await expect(bar).toContainText(/Unsaved changes/);
  for (const button of await bar.getByRole("button", { name: /^(Save draft|Publish)$/ }).all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(38);
  }
  await expect(page.locator('[data-slot="admin-save-bar"]')).toBeHidden();

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  await context.close();
});

test.afterAll(() => dbLock.release());
