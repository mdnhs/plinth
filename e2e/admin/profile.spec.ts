import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import { profile, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_PROFILE as PROFILE_DEFAULTS, seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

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

test("[PRO-020..027] [PRO-033] [PRO-034] [PRO-042] [PRO-045] desktop /admin/profile saves draft, opens cover picker, publishes, updates shell & passes axe", async ({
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

test("[PRO-027] [PRO-035] [PRO-045] mobile /admin/profile fits 390px without overflow and passes axe", async ({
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

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  await context.close();
});

test.afterAll(() => dbLock.release());
