import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { experience } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { listHeaderFigma } from "../../src/features/experience/components/public/experience-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  LIST_INTRO,
  openFixture,
  revalidateExperience,
  seedPublicExperience,
  serveE2eMedia,
  setPageTheme,
  stripeMasks,
  navbarMasks,
  expectPageStripes,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";
import { hideFooterRows } from "../support/pages-public";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const WIDTHS = {
  "desktop-1920": 1920,
  "desktop-1440": 1440,
  "tablet-768": 768,
  "mobile-390": 390,
} as const;
const widthOf = (info: TestInfo) => WIDTHS[info.project.name as keyof typeof WIDTHS];
const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
const light: E2eTheme = { mode: "light", accent: "green" };

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicExperience(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicExperience(fx!, figmaRoles("card"), LIST_INTRO);
  await serveE2eMedia(page);
});

async function openList(page: Page) {
  const res = await page.goto(`${prodOrigin}/experience`);
  expect(res?.status()).toBe(200);
  // A role published after the build streams in behind the prerendered shell on its first request.
  await expect(slot(page, "experience-page-header-inner")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictHeader(page: Page, w: 1920 | 1440 | 768 | 390, theme: E2eTheme) {
  const f = listHeaderFigma(w);
  await expectMatchesFigma(slot(page, "experience-page-header-inner"), f.inner, theme);
  await expectMatchesFigma(slot(page, "experience-page-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "experience-page-intro"), f.intro, theme);
  await expectMatchesFigma(slot(page, "experience-stats"), f.stats, theme);
  await expectMatchesFigma(slot(page, "experience-stat").first().locator("dd"), f.statValue, theme);
  await expectMatchesFigma(slot(page, "experience-stat").first().locator("dt"), f.statLabel, theme);
}

test("[EXP-063] the list page header matches Figma (strict layer) and counts the shown roles", async ({
  page,
}, info) => {
  await openList(page);
  await strictHeader(page, widthOf(info), light);
  await expectPageStripes(page, widthOf(info));
  await expect(slot(page, "experience-stat")).toHaveText(["ROLES3", "COMPANIES2", "SINCE2022"]);
  await expect(slot(page, "experience-item")).toHaveCount(3);
});

test("[EXP-063] the whole list page above the footer matches the Figma frame pixels", async ({
  page,
}) => {
  await openList(page);
  // OD-109: no Contact Me and no Resume without a PDF, so the navbar actions are masked; text and images too.
  // The frame is cut just above the footer rows (OD-109); the site footer's hatch divider stays (PGS-060).
  await hideFooterRows(page);
  await expectScreenshotMatchesFigma(page.locator("body"), "experience-list-page", {
    maskImages: true,
    // List markers are ::marker boxes the text mask cannot reach (Figma draws them as text), as in rich-text.spec.
    maskElements: [
      ...(await navbarMasks(page)),
      page.locator('[data-slot="rich-text"] ul').first(),
      // Pill widths follow the text width, which Chrome and Figma set ~1px apart; the strict layer checks the pills.
      ...(await slot(page, "experience-tags").all()),
      // OD-133: each Figma frame stretches its own hatch vector; the strips are checked by expectPageStripes.
      ...(await stripeMasks(page)),
    ],
    iconBudget: 20,
    cornerCap: 28,
  });
});

test("[EXP-087] the list page header passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openList(page);
  await setPageTheme(page, "dark", "green");
  await strictHeader(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictHeader(page, w, { mode: "light", accent: "violet" });
});

test("[EXP-075] the list page has the Experience title, the intro as description and a canonical URL", async ({
  page,
}) => {
  await openList(page);
  await expect(page).toHaveTitle(/^Experience/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", LIST_INTRO);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${prodOrigin}/experience`,
  );
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toMatch(/\/experience\/opengraph-image/);
  const image = await page.request.get(og!);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
});

test("[EXP-069] a role off the homepage leaves the list; with no shown role /experience answers 404", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db
    .update(experience)
    .set({ showOnHomepage: false })
    .where(eq(experience.slug, "halcyon-software"));
  await revalidateExperience(api);
  await openList(page);
  await expect(slot(page, "experience-item")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Jr. Software Engineer" })).toBeVisible();
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#experience article")).toHaveCount(2);

  await db.update(experience).set({ showOnHomepage: false });
  await revalidateExperience(api);
  const res = await page.goto(`${prodOrigin}/experience`);
  expect(res?.status()).toBe(404);
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#experience")).toHaveCount(0);
});

test("[EXP-086] the list page passes axe in Light and Dark", async ({ page }, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openList(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});
