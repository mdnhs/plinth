import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import {
  blogPost,
  experience,
  project,
  sitePages,
  siteSettings,
  user,
} from "../../src/server/db/schema";
import { SITE_SETTINGS_DEFAULTS } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { seoCardFigma } from "../../src/features/site-settings/components/settings.figma";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.95.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

async function resetSeoDb(targetDb: Db) {
  // Roles left by other specs (sample roles) add the experience-gallery-alt check (EXP-077); this spec counts checks
  // without them; projects left behind would fail the projects-meta-description check (PRJ-078) the same way.
  await targetDb.delete(experience);
  await targetDb.delete(project);
  // Integration (2026-12-08): posts and pages left by the Blog and Pages specs (or the sample seed) would fail the
  // blog-title-length (BLG-079) and pages-meta-description (PGS-102) checks; this spec counts them passing.
  await targetDb.delete(blogPost);
  await targetDb.delete(sitePages);
  await targetDb
    .insert(siteSettings)
    .values({
      id: 1,
      ...SITE_SETTINGS_DEFAULTS,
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
  await resetSeoDb(db);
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
    await resetSeoDb(db);
    if (owner) {
      await db.delete(user).where(eq(user.id, owner.id));
    }
  }
  await closeDb?.();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "seo specs run on desktop-1440 and mobile-390");
  }
});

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

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

test("[SEO-020] /admin/seo cards match Figma 2088:16351: H4 card titles, header, footer (Light, Dark, violet)", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/seo`);
  const f = seoCardFigma;
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
    const cards = page.locator('[data-slot="seo-card"]');
    await expect(cards).toHaveCount(5);
    for (const card of await cards.all()) {
      await expectMatchesFigma(card, f.card, theme);
      await expectMatchesFigma(card.locator('[data-slot="seo-card-header"]'), f.header, theme);
      await expectMatchesFigma(card.locator("h2"), f.title, theme);
      await expectMatchesFigma(
        card.locator('[data-slot="seo-card-header"] p'),
        f.description,
        theme,
      );
    }
    await expectMatchesFigma(page.locator('[data-slot="seo-card-footer"]'), f.footer, theme);
  }
  await applyTheme(page, themes[0]!);
  const defaults = page.locator('[data-slot="seo-card"]', {
    has: page.locator("#seo-defaults-heading"),
  });
  await expectScreenshotMatchesFigma(
    defaults.locator('[data-slot="seo-card-header"]'),
    "seo-card-header",
  );
  await context.close();
});

test("[SEO-021] [SEO-022] [SEO-024] [SEO-025] [SEO-027] [SEO-028] [SEO-029] [SEO-030] desktop /admin/seo runs check, persists score, saves defaults, toggles noindex with robots.txt update, and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  // resetSeoDb deleted the roles directly; an empty reorder revalidates the cached Experience reads, so the
  // experience-gallery-alt check (EXP-077) does not see roles left by other spec files.
  const roles = await context.request.get(`${prodOrigin}/api/admin/experience`);
  await context.request.put(`${prodOrigin}/api/admin/experience/order`, {
    headers: { origin: prodOrigin },
    data: { ids: [], version: (await roles.json()).orderVersion },
  });
  // The same for the cached Projects read (projects-meta-description, PRJ-078).
  const projects = await context.request.get(`${prodOrigin}/api/admin/projects`);
  await context.request.put(`${prodOrigin}/api/admin/projects/order`, {
    headers: { origin: prodOrigin },
    data: { ids: [], version: (await projects.json()).orderVersion },
  });

  await page.goto(`${prodOrigin}/admin/seo`);
  await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
  await expect(page.getByText("Homepage meta description is empty")).toBeVisible();

  // Desktop <-> Mobile Google preview switch (SEO-027).
  await page.getByRole("radio", { name: "Mobile" }).click();
  await expect(page.locator('[data-slot="google-snippet-preview"]')).toHaveAttribute(
    "data-mode",
    "mobile",
  );

  // Run SEO check persists result & timestamp across reload (SEO-024).
  await page.getByRole("button", { name: "Run SEO check" }).click();
  await expect(page.getByText(/last checked/i)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/last checked/i)).toBeVisible();

  // Save Defaults fixes empty description -> Run SEO check improves score to 92 / 100 (11 of 12 checks: the six
  // built-in checks plus Experience's experience-gallery-alt rule, EXP-077, the Projects
  // projects-meta-description rule, PRJ-078, the three pages-meta-description rules, PGS-102, and the Blog
  // blog-title-length rule, BLG-079, which all pass with no roles, projects, pages or posts).
  await page.getByLabel("Title template").fill("%s — Plinth Studio");
  await page
    .getByLabel("Default description")
    .fill(
      "Staff product engineer building reliable design systems, developer tools, fast accessible web applications, and open-source software.",
    );
  await page.getByRole("button", { name: "Save defaults" }).click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "SEO defaults saved" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Run SEO check" }).click();
  await expect(page.getByText("11 of 12 checks passed")).toBeVisible();
  await expect(page.getByText("92 / 100")).toBeVisible();

  // Disable indexing via confirmation dialog -> live GET /robots.txt returns Disallow: / and GET / contains noindex (SEO-030).
  await page.getByRole("switch", { name: "Let search engines index the site" }).click();
  const confirmDialog = page.getByRole("dialog");
  await expect(confirmDialog).toContainText("Hide site from search engines?");
  await confirmDialog.getByRole("button", { name: "Disable indexing" }).click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "Search indexing disabled" }),
  ).toBeVisible();

  const robotsDisabled = await context.request.get(`${prodOrigin}/robots.txt`);
  expect(robotsDisabled.ok()).toBe(true);
  expect(await robotsDisabled.text()).toContain("Disallow: /");

  const homeNoIndex = await context.request.get(`${prodOrigin}/`);
  expect(homeNoIndex.ok()).toBe(true);
  expect(await homeNoIndex.text()).toContain("noindex");

  // Re-enable indexing -> robots.txt returns Allow: /.
  await page.getByRole("switch", { name: "Let search engines index the site" }).click();
  await expect(page.locator('[data-slot="toast"]', { hasText: "Indexing enabled" })).toBeVisible();
  const robotsEnabled = await context.request.get(`${prodOrigin}/robots.txt`);
  expect(await robotsEnabled.text()).toContain("Allow: /");

  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `seo desktop axe ${mode}`).toEqual([]);
  }

  const current = await context.request.get(`${prodOrigin}/api/admin/settings`);
  if (current.ok()) {
    const body = (await current.json()) as { version: number };
    await context.request.patch(`${prodOrigin}/api/admin/settings`, {
      headers: { origin: prodOrigin },
      data: {
        version: body.version,
        description: SITE_SETTINGS_DEFAULTS.description,
        seo: {
          titleTemplate: null,
          indexingEnabled: true,
        },
      },
    });
  }

  await context.close();
});

test("[SEO-026] mobile /admin/seo renders cleanly with zero overflow and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin/seo`);
  await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();

  const overflow = await page.evaluate(() => {
    const clientWidth = document.documentElement.clientWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    if (scrollWidth <= clientWidth) return { overflow: false as const, offenders: [] as string[] };
    const offenders = [...document.querySelectorAll("*")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > clientWidth + 1;
      })
      .slice(0, 10)
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}[data-slot="${el.getAttribute("data-slot") ?? ""}"] right=${Math.round(el.getBoundingClientRect().right)} class="${el.className}"`,
      );
    return { overflow: true as const, clientWidth, scrollWidth, offenders };
  });
  expect(overflow).toEqual({ overflow: false, offenders: [] });

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);

  await context.close();
});

test.afterAll(() => dbLock.release());
