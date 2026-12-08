import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { homeSectionFigma } from "../../src/features/experience/components/public/experience-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  HOME_INTRO,
  openFixture,
  seedPublicExperience,
  serveE2eMedia,
  setPageTheme,
  stripeMasks,
  expectPageStripes,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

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

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  await seedPublicExperience(fx, figmaRoles("card"), HOME_INTRO);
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
  await serveE2eMedia(page);
});

async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#experience")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictSection(page: Page, w: 1920 | 1440 | 768 | 390, theme: E2eTheme) {
  const f = homeSectionFigma(w);
  await expectMatchesFigma(slot(page, "experience-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "experience-header-inner"), f.headerInner, theme);
  const header = page.locator('#experience [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  if (w === 390)
    expect(
      await header.locator("h2").evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.fontSize, s.fontWeight];
      }),
    ).toEqual(["24px", "700"]);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "experience-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(slot(page, "experience-timeline"), f.timeline, theme);
  const items = slot(page, "experience-item");
  await expect(items).toHaveCount(3);
  await expectMatchesFigma(items.first(), f.item, theme);
  await expectMatchesFigma(slot(page, "experience-rail").first(), f.rail, theme);
  await expectMatchesFigma(slot(page, "experience-logo").first(), f.logo, theme);
  await expectMatchesFigma(slot(page, "experience-line").first(), f.line, theme);
  await expectMatchesFigma(slot(page, "experience-role-dot"), f.roleDot, theme);
  await expectMatchesFigma(slot(page, "experience-content").first(), f.content, theme);
  const cards = page.locator('[data-slot="experience-content"] > div[data-state]');
  await expectMatchesFigma(cards.nth(0), f.cardOpen, theme);
  await expectMatchesFigma(cards.nth(1), f.cardClosed, theme);
  await expectMatchesFigma(cards.nth(2), f.cardClosed, theme);
  await expectMatchesFigma(slot(page, "experience-tags").first(), f.tags, theme);
  await expectMatchesFigma(slot(page, "experience-tag").first(), f.tag, theme);
  await expectMatchesFigma(slot(page, "experience-tag-more").first(), f.tagMore, theme);
}

const light: E2eTheme = { mode: "light", accent: "green" };

test("[EXP-061] the home Experience section matches the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openHome(page);
  await strictSection(page, w, light);
  // The 896 column sits centred; the stripes flank it from lg only (Figma 2019:909 / 54:3703).
  const inner = (await slot(page, "experience-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  await expectPageStripes(page, w);
});

test("[EXP-061] the whole home Experience section (divider, header, content) matches the Figma frame pixels", async ({
  page,
}) => {
  await openHome(page);
  // Text and images (logos) are masked; fills, borders, rails, stripes and the hatch divider are compared.
  await expectScreenshotMatchesFigma(page.locator("#experience"), "experience-home-section", {
    maskImages: true,
    maskElements: [
      page.locator('[data-slot="rich-text"] ul').first(),
      // Pill widths follow the text width, which Chrome and Figma set ~1px apart; the strict layer checks the pills.
      ...(await slot(page, "experience-tags").all()),
      // The hatch phase depends on the page height above the section (the e2e hero is not Figma's), so the strips
      // are compared in the list and detail page frames, which start at the top of the page.
      ...(await stripeMasks(page)),
    ],
    // Pill corners (r 13): measured 17 to 27 per corner band (docs/testing.md).
    cornerCap: 28,
    // List markers are ::marker boxes the text mask cannot reach (Figma draws them as text), as in rich-text.spec.
    iconBudget: 20,
  });
});

test("[EXP-087] the home section passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictSection(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictSection(page, w, { mode: "light", accent: "violet" });
  // "Present" follows the accent.
  const present = page.getByText("Present", { exact: true }).first();
  const color = await present.evaluate((el) => getComputedStyle(el).color);
  await setPageTheme(page, "light", "green");
  expect(await present.evaluate((el) => getComputedStyle(el).color)).not.toBe(color);
});

test("[EXP-060] the page renders the hero, then the Experience section, and the navbar links it", async ({
  page,
}) => {
  await openHome(page);
  // Let's Talk renders last whenever the sample contact content exists (MSG-070, e2e/contact): not this spec's subject.
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
  );
  expect(order).toEqual(["hero", "experience"]);
  await expect(page.locator("#experience")).toHaveClass(/scroll-mt-14/);
  const links = page.locator('[data-slot="home-navbar"] a[href="#experience"]');
  expect(await links.count()).toBeGreaterThan(0);
});

test("[EXP-062] the first card starts open, others closed, each toggles on its own; View Details links the role", async ({
  page,
}) => {
  await openHome(page);
  const toggles = page.locator("#experience button[aria-expanded]");
  await expect(toggles).toHaveCount(3);
  await expect(toggles.nth(0)).toHaveAttribute("aria-expanded", "true");
  await expect(toggles.nth(1)).toHaveAttribute("aria-expanded", "false");
  await toggles.nth(1).click();
  await expect(toggles.nth(1)).toHaveAttribute("aria-expanded", "true");
  await expect(toggles.nth(0)).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator("#experience").getByRole("link", { name: "View Details" }).first(),
  ).toHaveAttribute("href", "/experience/kestrel-labs");
  await expect(
    page.locator("#experience").getByText("Present (", { exact: false }).first(),
  ).toBeVisible();
  await expect(page.locator("#experience").getByRole("link", { name: /View all/ })).toHaveAttribute(
    "href",
    "/experience",
  );
});

test("[EXP-086] the home page with the Experience section passes axe in Light and Dark", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openHome(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
  const articles = page.locator("#experience article");
  await expect(articles).toHaveCount(3);
  await expect(articles.first().getByRole("heading", { name: "Software Engineer" })).toBeVisible();
});
