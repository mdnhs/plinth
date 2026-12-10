import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import {
  blogPost,
  blogPostSlugRedirect,
  education,
  experience,
  project,
  projectSlugRedirect,
  techStackGroups,
  testimonials,
  user,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { expectInsetBorder } from "../support/inset-border";
import { applyTheme, type E2eTheme } from "../support/theme";
import {
  overviewFigma,
  overviewOffsets,
} from "../../src/features/admin-shell/components/overview.figma";

// Header: copy-01 + plus-sign 16px, measured 19 outside the arcs (8 + 2 x 6 = 20).
const OVERVIEW_ICON_BUDGET = 6;
// Quick actions: four 20px icons, measured 84 (8 + 4 x 20 = 88).
const QUICK_ACTIONS_ICON_BUDGET = 20;

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyDesktopOrMobile = (testInfo: TestInfo, target: "desktop-1440" | "mobile-390") =>
  test.skip(testInfo.project.name !== target, `runs on ${target}`);

const ip = () => `10.96.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  await seed(db);
  // The greeting uses the published name: seed the fictional sample profile explicitly.
  await seedSample(db);
  // The desktop test counts Experience only: sample projects and the education entry (re-inserted whenever another
  // spec left their tables empty) would add to Published items and Drafts. The Overview reads them uncached.
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(education);
  // The sample tech stack would add 18 published items and a missing-logo attention row (TEC-077); deleting the
  // groups cascades to their technologies.
  await db.delete(techStackGroups);
  // The sample testimonials would add 3 published items and a done "2+ testimonials" check (TST-077).
  await db.delete(testimonials);
  // The sample blog posts would add published items, a draft and the "First blog post pinned" check (BLG-080;
  // integration, 2026-12-08).
  await db.delete(blogPostSlugRedirect);
  await db.delete(blogPost);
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
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  if (testInfo.project.name !== "desktop-1440" && testInfo.project.name !== "mobile-390") {
    test.skip(true, "overview specs run on desktop-1440 and mobile-390");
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

async function expectOffset(
  page: Page,
  selector: string,
  origin: string,
  expected: { x: number; y: number },
) {
  const [box, base] = [
    await page.locator(selector).first().boundingBox(),
    await page.locator(origin).first().boundingBox(),
  ];
  expect(Math.abs(box!.x - base!.x - expected.x), `${selector} x`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(box!.y - base!.y - expected.y), `${selector} y`).toBeLessThanOrEqual(0.5);
}

test("[ADM-040] [ADM-043] [ADM-044] [ADM-046] desktop overview matches Figma 2062:7232 (strict, Light/Dark/violet)", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin`);
  const d = page.locator('[data-slot="overview-desktop"]');
  await expect(d.locator("h1")).toBeVisible();
  const f = overviewFigma;
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(d.locator("h1")).toBeVisible();
    await expectMatchesFigma(d.locator('[data-slot="overview-header"]'), f.header, theme);
    await expectMatchesFigma(d.locator("h1"), f.headerTitle, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="overview-header"] p'),
      f.headerDescription,
      theme,
    );
    await expectMatchesFigma(
      d.locator('[data-slot="overview-header-actions"]'),
      f.headerActions,
      theme,
    );
    const attention = d.locator('[data-slot="overview-attention"]');
    await expectMatchesFigma(attention, f.attentionCard, theme);
    await expectMatchesFigma(
      attention.locator('[data-slot="overview-card-header"]'),
      f.cardHeader,
      theme,
    );
    await expectMatchesFigma(attention.locator("h2"), f.cardTitle, theme);
    await expectMatchesFigma(
      attention.locator('[data-slot="overview-card-header"] > span'),
      f.cardMeta,
      theme,
    );
    const row = attention.locator('[data-slot="overview-attention-row"]').first();
    await expectMatchesFigma(row, f.attentionRow, theme);
    await expectMatchesFigma(
      row.locator('[data-slot="overview-attention-icon"]'),
      f.attentionIcon,
      theme,
    );
    const activity = d.locator('[data-slot="overview-activity"]');
    await expectMatchesFigma(activity, f.activityCard, theme);
    await expectMatchesFigma(
      activity.locator('[data-slot="overview-card-header"]'),
      f.cardHeader,
      theme,
    );
    const completeness = d.locator('[data-slot="overview-completeness"]');
    await expectMatchesFigma(completeness, f.completenessCard, theme);
    for (const check of await completeness.locator('[data-slot="overview-check"]').all())
      await expectMatchesFigma(check, f.check, theme);
    const todo = completeness.locator('[data-slot="overview-check-todo"]').first();
    await expectMatchesFigma(todo, f.checkTodoWrap, theme);
    await expectMatchesFigma(todo.locator("span"), f.checkTodoCircle, theme);
    await expectInsetBorder(todo.locator("span"), 1.5, "border");
    const quick = d.locator('[data-slot="overview-quick-actions"]');
    await expectMatchesFigma(quick, f.quickActionsCard, theme);
    for (const action of await quick.locator('[data-slot="overview-quick-action"]').all()) {
      await expectMatchesFigma(action, f.quickAction, theme);
      await expectMatchesFigma(action.locator("svg"), f.quickActionIcon, theme);
    }
  }
  // The first attention row's action is Primary (Figma Reply), the others Outline.
  const actions = d.locator('[data-slot="overview-attention-row"] [data-slot="button"]');
  await expect(actions.first()).toHaveClass(/bg-primary/);
  for (const other of (await actions.all()).slice(1))
    await expect(other).toHaveClass(/border-input/);
  const content = "main#main-content";
  await expectOffset(page, '[data-slot="overview-header"]', content, { x: 0, y: 0 });
  const header = '[data-slot="overview-header"]';
  await expectOffset(page, '[data-slot="overview-header-actions"]', header, {
    x: overviewOffsets.headerActions.x - overviewOffsets.header.x,
    y: overviewOffsets.headerActions.y - overviewOffsets.header.y,
  });
  await expectOffset(page, '[data-slot="overview-attention"]', header, {
    x: overviewOffsets.attentionCard.x - overviewOffsets.header.x,
    y: overviewOffsets.attentionCard.y - overviewOffsets.header.y,
  });
  await expectOffset(page, '[data-slot="overview-completeness"]', header, {
    x: overviewOffsets.completenessCard.x - overviewOffsets.header.x,
    y: overviewOffsets.completenessCard.y - overviewOffsets.header.y,
  });
  await context.close();
});

test("[ADM-040] [ADM-046] overview header and Quick actions match the Figma pixels outside text", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInContext(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin`);
  await applyTheme(page, themes[0]!);
  const d = page.locator('[data-slot="overview-desktop"]');
  await expect(d.locator("h1")).toBeVisible();
  // copy-01 and plus-sign 16px. Measured: docs/testing.md.
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="overview-header"]'),
    "overview-header",
    {
      iconBudget: OVERVIEW_ICON_BUDGET,
    },
  );
  // Four 20px icons (briefcase-01, code-folder, note-edit, user).
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="overview-quick-actions"]'),
    "overview-quick-actions",
    {
      iconBudget: QUICK_ACTIONS_ICON_BUDGET,
    },
  );
  await context.close();
});

/** What the Experience Overview source (EXP-080) reports for the roles now in the test branch. */
async function experienceCounts() {
  const rows = await db!
    .select({ status: experience.status, hasDraft: experience.draft })
    .from(experience);
  return {
    published: rows.filter((r) => r.status === "published").length,
    drafts: rows.filter((r) => r.status === "draft" || r.hasDraft !== null).length,
  };
}

test("[ADM-040] [ADM-043] [ADM-045] [ADM-064] [EXP-080] desktop /admin overview renders the greeting, attention items and the Experience counts and activity, copies the link, shows the offline banner, and passes axe", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "desktop-1440");

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  const desktop = page.locator('[data-slot="overview-desktop"]');
  await expect(
    desktop.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
  ).toBeVisible();
  // The sample profile gives two attention rows; every Experience draft adds one (EXP-080).
  const counts = await experienceCounts();
  expect(counts.published).toBeGreaterThan(0);
  await expect(desktop.getByText(`${2 + counts.drafts} items`)).toBeVisible();
  await expect(desktop.getByText("Complete your hero profile")).toBeVisible();
  const stat = (label: string) =>
    desktop
      .locator('[data-slot="stat-card"]', { hasText: label })
      .locator('[data-slot="stat-card-value"]');
  await expect(stat("Published items")).toHaveText(String(counts.published));
  await expect(stat("Drafts")).toHaveText(String(counts.drafts));
  // Publishes of the seeded roles are the Recent activity (no "No activity yet.").
  const activity = desktop.locator('[data-slot="overview-activity"]');
  await expect(activity.locator('[data-slot="overview-event"]').first()).toContainText(
    /You (published|saved a draft of) /,
  );
  await expect(activity.getByText("No activity yet.")).toHaveCount(0);

  await desktop.getByRole("button", { name: "Copy portfolio link" }).click();
  await expect(
    page.locator('[data-slot="toast"]', { hasText: "Portfolio link copied" }),
  ).toBeVisible();

  // Offline banner appears immediately on network loss and clears on reconnect (ADM-064).
  await context.setOffline(true);
  await expect(page.locator('[data-slot="offline-banner"]')).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator('[data-slot="offline-banner"]')).toBeHidden();

  for (const mode of ["light", "dark"] as const) {
    await context.addCookies([{ name: "plinth-mode", value: mode, url: prodOrigin }]);
    await page.reload();
    await expect(
      desktop.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
    ).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `overview desktop axe ${mode}`).toEqual([]);
  }

  await context.close();
});

test("[ADM-030] [ADM-050] mobile /admin overview renders compact zero cards and quick add tiles cleanly", async ({
  browser,
}, testInfo) => {
  onlyDesktopOrMobile(testInfo, "mobile-390");

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInContext(context);
  const page = await context.newPage();

  await page.goto(`${prodOrigin}/admin`);
  const mobile = page.locator('[data-slot="overview-mobile"]');
  await expect(
    mobile.getByRole("heading", { name: /^Good (morning|afternoon|evening), Alex$/, level: 1 }),
  ).toBeVisible();
  await expect(mobile.getByText("Complete your hero profile")).toBeVisible();
  await expect(mobile.getByText("Unread")).toBeVisible();
  await expect(mobile.getByText("Draft")).toBeVisible();
  await expect(mobile.getByText("Complete", { exact: true })).toBeVisible();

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
