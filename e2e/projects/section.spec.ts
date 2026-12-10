import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { project } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  cardFigma,
  homeSectionFigma,
  type Width,
} from "../../src/features/projects/components/public/projects-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  expectPageStripes,
  openFixture,
  serveE2eMedia,
  setPageTheme,
  stripeMasks,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearPublicProjects,
  expectStackRow,
  figmaProjects,
  PROJECTS_HOME_INTRO,
  revalidateProjects,
  seedPublicProjects,
} from "../support/projects-public";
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
const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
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
    await clearPublicProjects(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicProjects(fx!, figmaProjects("card"), PROJECTS_HOME_INTRO);
  await serveE2eMedia(page);
});

async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#projects")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictSection(page: Page, w: Width, theme: E2eTheme) {
  const f = homeSectionFigma(w);
  const c = cardFigma(w);
  await expectMatchesFigma(slot(page, "projects-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "projects-header-inner"), f.headerInner, theme);
  const header = page.locator('#projects [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "projects-content-inner"), f.contentInner, theme);
  const grid = page.locator('#projects [data-slot="project-grid"]');
  await expectMatchesFigma(grid, f.grid, theme);
  const card = grid.locator('[data-slot="project-card"]').first();
  await expectMatchesFigma(card, c.card, theme);
  await expectMatchesFigma(card.locator('[data-slot="media"]'), c.media, theme);
  await expectMatchesFigma(card.locator('[data-slot="screenshot"]'), c.screenshot, theme);
  await expectMatchesFigma(card.locator('[data-slot="project-card-meta"]'), c.meta, theme);
  await expectMatchesFigma(card.locator('[data-slot="project-card-title"]'), c.title, theme);
  await expectMatchesFigma(card.locator('[data-slot="project-card-summary"]'), c.summary, theme);
  await expectMatchesFigma(card.locator('[data-slot="open"]'), c.open, theme);
  await expectMatchesFigma(card.locator('[data-slot="impact"]'), c.impact, theme);
  await expectMatchesFigma(card.locator('[data-slot="impact"] span').last(), c.impactText, theme);
  await expectMatchesFigma(card.locator('[data-slot="project-card-tag"]').first(), c.tag, theme);
  await expectMatchesFigma(card.locator('[data-slot="project-card-more"]'), c.more, theme);
}

/**
 * Invisible boxes over the 24px band around an element: the hovered card's Shadow/md bleed, which Figma renders
 * darker than Chrome (as the card gallery spec, which compares the hover card inside its box only).
 */
async function shadowBandMasks(page: Page, el: Locator, band = 24) {
  await el.evaluate((node, b) => {
    for (const old of document.querySelectorAll('[data-e2e="shadow-band"]')) old.remove();
    const r = node.getBoundingClientRect();
    const boxes = [
      [r.left - b, r.top - b, r.width + 2 * b, b],
      [r.left - b, r.bottom, r.width + 2 * b, b],
      [r.left - b, r.top, b, r.height],
      [r.right, r.top, b, r.height],
    ];
    for (const [x, y, w, h] of boxes) {
      const mask = document.createElement("div");
      mask.dataset.e2e = "shadow-band";
      Object.assign(mask.style, {
        position: "absolute",
        left: `${x! + window.scrollX}px`,
        top: `${y! + window.scrollY}px`,
        width: `${w}px`,
        height: `${h}px`,
        opacity: "0",
        pointerEvents: "none",
      });
      document.body.append(mask);
    }
  }, band);
  return page.locator('[data-e2e="shadow-band"]').all();
}

test("[PRJ-061] the home Projects section matches the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openHome(page);
  await strictSection(page, w, light);
  if (w === 390)
    expect(
      await page
        .locator('#projects [data-slot="section-header"] h2')
        .evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]),
    ).toEqual(["24px", "700"]);
  const inner = (await slot(page, "projects-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  await expect(page.locator('#projects [data-slot="project-card"]')).toHaveCount(4);
  await expectStackRow(page.locator('#projects [data-slot="project-card"]'), w);
  await expectPageStripes(page, w);
});

test("[PRJ-061] the whole home Projects section (divider, header, content) matches the Figma frame pixels", async ({
  page,
}) => {
  await openHome(page);
  await expectScreenshotMatchesFigma(page.locator("#projects"), "projects-home-section", {
    maskImages: true,
    maskElements: [
      // Pill widths follow the text width, which Chrome and Figma set ~1px apart; the strict layer checks the pills.
      ...(await page.locator('#projects [data-slot="project-card-tags"]').all()),
      ...(await page.locator('#projects [data-slot="impact"]').all()),
      // The clamped summary's ellipsis glyph sits outside the text rects; the strict layer checks the summary box.
      ...(await page.locator('#projects [data-slot="project-card-summary"]').all()),
      // The hatch phase depends on the page height above the section (OD-133); the list and detail frames compare it.
      ...(await stripeMasks(page)),
    ],
    cornerCap: 28,
    // Figma's Shadow/md bleed around the screenshots renders darker than Chrome's (as the card gallery spec).
    imagePad: 2,
    // The open arrows are 18px icons drawn as vectors in Figma (the text mask does not cover them).
    iconBudget: 40,
  });
});

test("[PRJ-087] the home section passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictSection(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictSection(page, w, { mode: "light", accent: "violet" });
  // The impact pill follows the accent.
  const pill = page.locator('#projects [data-slot="impact"]').first();
  const violet = await pill.evaluate((el) => getComputedStyle(el).backgroundColor);
  await setPageTheme(page, "light", "green");
  expect(await pill.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(violet);
});

test("[PRJ-063] hovering a card shows its Hover state and dims the others (strict layer and Figma 32:226 pixels)", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "1440 (32:226)");
  await openHome(page);
  const grid = page.locator('#projects [data-slot="project-grid"]');
  const cards = grid.locator('[data-slot="project-card"]');
  // The sticky home navbar would cover the grid's top rows in the screenshot (32:226 has no navbar).
  await page.locator('[data-slot="home-navbar"]').evaluate((el) => {
    (el as HTMLElement).style.visibility = "hidden";
  });
  await grid.scrollIntoViewIfNeeded();
  await cards.first().hover();
  const c = cardFigma(1440);
  await expect(cards.first()).toHaveAttribute("data-active", "true");
  // The dim fades in (a transition): wait for its end value before measuring.
  await expect(cards.nth(1).locator('[data-slot="media"]')).toHaveCSS("opacity", "0.45");
  await expectMatchesFigma(cards.first(), c.cardHover, light);
  await expectMatchesFigma(cards.first().locator('[data-slot="open"]'), c.openHover, light);
  await expectMatchesFigma(cards.nth(1).locator('[data-slot="media"]'), c.mediaDimmed, light);
  await expectMatchesFigma(cards.first().locator('[data-slot="media"]'), c.media, light);
  await expectScreenshotMatchesFigma(grid, "projects-hover", {
    maskImages: true,
    maskElements: [
      ...(await shadowBandMasks(page, cards.first())),
      ...(await grid.locator('[data-slot="project-card-tags"]').all()),
      ...(await grid.locator('[data-slot="impact"]').all()),
      ...(await grid.locator('[data-slot="project-card-summary"]').all()),
    ],
    cornerCap: 28,
    imagePad: 2,
    iconBudget: 40,
  });
  // Leaving the grid restores every card.
  await page.mouse.move(5, 5);
  await expect(grid.locator(".opacity-45")).toHaveCount(0);
});

test("[PRJ-063] keyboard focus inside a card dims the others; reduced motion keeps the states without transitions", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "1440");
  await openHome(page);
  const grid = page.locator('#projects [data-slot="project-grid"]');
  await grid.getByRole("link", { name: "Tripwell" }).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(grid.locator('[data-slot="project-card"]').nth(1)).toHaveAttribute(
    "data-active",
    "true",
  );
  await expect(grid.locator(".opacity-45")).toHaveCount(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await grid
      .locator('[data-slot="media"]')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toMatch(/^0s/);
  await expect(grid.locator(".opacity-45")).toHaveCount(3);
});

test("[PRJ-063] touch input never dims", async ({ page }, info) => {
  test.skip(widthOf(info) !== 390, "390 (emulated touch)");
  // With `hasTouch` Chrome reports `hover: none`, so this cannot tell the pointer-type guard from the hover-media
  // guard; the hybrid case (a hover-capable device touched) is the unit test "touch input and a device without
  // hover never dim" (`project-public.test.tsx`).
  await openHome(page);
  const grid = page.locator('#projects [data-slot="project-grid"]');
  const media = grid.locator('[data-slot="media"]').first();
  await media.scrollIntoViewIfNeeded();
  const box = (await media.boundingBox())!;
  // One emulated finger resting on the card (CDP touch, as Playwright's tap) and lifted off it again; a tap would
  // follow the card's link, so the finger is cancelled instead of released.
  const cdp = await page.context().newCDPSession(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await page.waitForTimeout(300);
  await expect(grid.locator(".opacity-45")).toHaveCount(0);
  await expect(grid.locator('[data-active="true"]')).toHaveCount(0);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await expect(grid.locator(".opacity-45")).toHaveCount(0);
});

test("[PRJ-060] the page renders the hero, then the Projects section, and the navbar links it", async ({
  page,
}) => {
  await openHome(page);
  // Let's Talk renders last whenever the sample contact content exists (MSG-070, e2e/contact): not this spec's subject.
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
  );
  expect(order).toEqual(["hero", "projects"]);
  await expect(page.locator("#projects")).toHaveClass(/scroll-mt-14/);
  expect(
    await page.locator('[data-slot="home-navbar"] a[href="#projects"]').count(),
  ).toBeGreaterThan(0);
  await expect(page.locator("#projects").getByRole("link", { name: /View all/ })).toHaveAttribute(
    "href",
    "/projects",
  );
});

test("[PRJ-060] the layout hides the section and its navbar link", async ({ page }, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { api } = fx!;
  const layout = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: {
      version: layout.version,
      sections: (layout.sections as { type: string; visible: boolean }[]).map((s) =>
        s.type === "projects" ? { ...s, visible: false } : s,
      ),
    },
  });
  expect(res.ok()).toBe(true);
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await expect(page.locator("#projects")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#projects"]')).toHaveCount(0);
});

test("[PRJ-062] cards show ROLE · YEAR, the -w960 cover, three stack items and +N; links follow the case study rule", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db } = fx!;
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "canvasly"));
  await db
    .update(project)
    .set({ showCaseStudy: false, liveUrl: null })
    .where(eq(project.slug, "basketly"));
  await revalidateProjects(fx!.api);
  await openHome(page);
  const cards = page.locator('#projects [data-slot="project-card"]');
  await expect(cards.first().locator('[data-slot="project-card-meta"]')).toHaveText(
    "FRONTEND LEAD · 2025",
  );
  // The browser picks a cover variant for the 336px slot (never the 1600 one at this density).
  const img = cards.first().locator('[data-slot="screenshot"] img');
  await expect(img).toHaveJSProperty("complete", true);
  expect(await img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toMatch(
    /-w(480|960)\.webp$/,
  );
  await expect(cards.first().locator('[data-slot="project-card-tag"]')).toHaveText([
    "Next.js",
    "Tailwind CSS",
    "Accessibility",
  ]);
  await expect(cards.first().locator('[data-slot="project-card-more"]')).toHaveText("+1, Zustand");
  await expect(cards.nth(0).getByRole("link")).toHaveAttribute("href", "/projects/skyvoya");
  const external = cards.nth(2).getByRole("link");
  await expect(external).toHaveAttribute("href", "https://canvasly.app");
  await expect(external).toHaveAttribute("target", "_blank");
  await expect(external).toHaveAttribute("rel", "noopener noreferrer");
  // The new-tab hint is the link's description, not part of the card heading's name.
  await expect(external).toHaveAccessibleName("Canvasly");
  await expect(external).toHaveAccessibleDescription("Live site, opens in a new tab");
  await expect(cards.nth(3).getByRole("link")).toHaveCount(0);
  await expect(cards.nth(3).locator('[data-slot="open"]')).toHaveCount(0);
});

test("[PRJ-069] a project off the homepage leaves the section; no shown project skips it", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db.update(project).set({ showOnHomepage: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ status: "draft" }).where(eq(project.slug, "canvasly"));
  await revalidateProjects(api);
  await openHome(page);
  await expect(page.locator("#projects h3")).toHaveText(["Skyvoya", "Basketly"]);
  await db.update(project).set({ showOnHomepage: false });
  await revalidateProjects(api);
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(page.locator("#hero")).toBeVisible();
    await expect(page.locator("#projects")).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
});

test("[PRJ-086] the home page with the Projects section passes axe in Light and Dark", async ({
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
});
