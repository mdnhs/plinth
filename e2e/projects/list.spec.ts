import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { project } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  listFigma,
  type Width,
} from "../../src/features/projects/components/public/projects-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  expectPageStripes,
  navbarMasks,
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
  expectNoHorizontalOverflow,
  expectStackRow,
  figmaProjects,
  PROJECTS_LIST_INTRO,
  revalidateProjects,
  seedPublicProjects,
} from "../support/projects-public";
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
const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
const light: E2eTheme = { mode: "light", accent: "green" };
const LIST = `${prodOrigin}/projects`;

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
  await seedPublicProjects(fx!, figmaProjects("card"), PROJECTS_LIST_INTRO);
  await serveE2eMedia(page);
});

async function openList(page: Page, search = "") {
  const res = await page.goto(`${LIST}${search}`);
  expect(res?.status()).toBe(200);
  await expect(slot(page, "projects-page-header-inner")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictList(page: Page, w: Width, theme: E2eTheme) {
  const f = listFigma(w);
  await expectMatchesFigma(slot(page, "projects-page-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "projects-page-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "projects-page-intro"), f.intro, theme);
  await expectMatchesFigma(slot(page, "project-filter"), f.chips, theme);
  const chips = slot(page, "project-filter-chip");
  await expectMatchesFigma(chips.first(), f.chipActive, theme);
  await expectMatchesFigma(chips.nth(1), f.chip, theme);
  await expectMatchesFigma(slot(page, "projects-list-inner"), f.gridInner, theme);
  await expectMatchesFigma(slot(page, "project-grid"), f.grid, theme);
  await expectMatchesFigma(slot(page, "projects-count"), f.count, theme);
}

test("[PRJ-064] the list page matches Figma at this width (strict layer): header, chips, grid and footnote", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openList(page);
  await strictList(page, w, light);
  await expectPageStripes(page, w);
  await expect(slot(page, "project-filter-chip")).toHaveText([
    "All",
    "Web apps",
    "Platforms",
    "Plugins",
    "Dashboards",
  ]);
  await expect(slot(page, "project-card")).toHaveCount(4);
  await expectStackRow(slot(page, "project-card"), w);
  await expect(slot(page, "projects-count")).toHaveText("Showing 4 projects");
  // The cards' titles are H2 under the page H1 (PRJ-086).
  await expect(page.locator('[data-slot="project-card"] h2')).toHaveText([
    "Skyvoya",
    "Tripwell",
    "Canvasly",
    "Basketly",
  ]);
});

test("[PRJ-064] the whole list page above the footer matches the Figma frame pixels", async ({
  page,
}) => {
  await openList(page);
  // The frame is cut just above the footer rows (OD-109); the site footer's hatch divider stays (PGS-060).
  await hideFooterRows(page);
  await expectScreenshotMatchesFigma(page.locator("body"), "projects-list-page", {
    maskImages: true,
    maskElements: [
      ...(await navbarMasks(page)),
      ...(await page.locator('[data-slot="project-card-tags"]').all()),
      ...(await page.locator('[data-slot="impact"]').all()),
      // The clamped summary's ellipsis glyph sits outside the text rects; the strict layer checks the summary box.
      ...(await page.locator('[data-slot="project-card-summary"]').all()),
      // Chip widths follow the text width (as the pills); the strict layer checks the chips.
      slot(page, "project-filter"),
      // OD-133: each Figma frame stretches its own hatch vector; the strips are checked by expectPageStripes.
      ...(await stripeMasks(page)),
    ],
    cornerCap: 28,
    // Figma's Shadow/md bleed around the screenshots renders darker than Chrome's (as the card gallery spec).
    imagePad: 2,
    iconBudget: 40,
  });
});

test("[PRJ-087] the list page passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openList(page);
  await setPageTheme(page, "dark", "green");
  await strictList(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictList(page, w, { mode: "light", accent: "violet" });
});

test("[PRJ-065] a chip filters in the browser with ?category= (replace); Back leaves the page", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await page.goto(`${prodOrigin}/`);
  await openList(page);
  const before = await page.evaluate(() => history.length);
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.getByRole("button", { name: "Platforms" }).click();
  await expect(page).toHaveURL(/\/projects\?category=platforms$/);
  await expect(page.getByRole("button", { name: "Platforms" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-slot="project-card"] h2')).toHaveText(["Tripwell"]);
  await expect(slot(page, "projects-count")).toHaveText("Showing 1 project");
  await page.getByRole("button", { name: "Plugins" }).click();
  await expect(page).toHaveURL(/\?category=plugins$/);
  expect(await page.evaluate(() => history.length)).toBe(before);
  // Filtering is client-side: no document or RSC request for the page.
  expect(requests.filter((u) => u.includes("/projects"))).toEqual([]);
  await page.getByRole("button", { name: "All" }).click();
  await expect(page).toHaveURL(LIST);
  await expect(slot(page, "project-card")).toHaveCount(4);
});

test("[PRJ-065] a direct ?category= applies on load and an unknown value shows All", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440 && widthOf(info) !== 390, "1440 and 390");
  await openList(page, "?category=dashboards");
  await expect(page.getByRole("button", { name: "Dashboards" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('[data-slot="project-card"] h2')).toHaveText(["Basketly"]);
  await openList(page, "?category=nope");
  await expect(page.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  await expect(slot(page, "project-card")).toHaveCount(4);
});

test("[PRJ-064] fewer than two categories hide the chips", async ({ page }, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  await fx!.db.update(project).set({ category: "Web apps" });
  await revalidateProjects(fx!.api);
  await openList(page);
  await expect(slot(page, "project-filter")).toHaveCount(0);
  await expect(slot(page, "project-card")).toHaveCount(4);
});

test("[PRJ-022] GET /api/projects lists exactly what /projects renders, in order, with the same links", async ({
  page,
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  // One hidden project (off the homepage) and one whose case study is off (its card links the live site).
  await db.update(project).set({ showOnHomepage: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "canvasly"));
  await revalidateProjects(api);
  await openList(page);
  // What the browser shows: each card's title and link, read from the rendered page.
  const rendered = await page.locator('[data-slot="project-card"]').evaluateAll((cards) =>
    cards.map((card) => ({
      // The visible title: the link's (or heading's) first text node, without the new-tab hint.
      name: (card.querySelector("h2 a") ??
        card.querySelector("h2"))!.childNodes[0]!.textContent!.trim(),
      href: card.querySelector("h2 a")?.getAttribute("href") ?? null,
      meta: card.querySelector('[data-slot="project-card-meta"]')?.textContent ?? "",
      summary: card.querySelector('[data-slot="project-card-summary"]')?.textContent ?? "",
    })),
  );
  const res = await request.get(`${prodOrigin}/api/projects`);
  expect(res.status()).toBe(200);
  const { items } = (await res.json()) as {
    items: {
      slug: string;
      name: string;
      role: string;
      year: number;
      summary: string;
      liveUrl: string | null;
      detailUrl: string | null;
    }[];
  };
  expect(rendered.map((r) => r.name)).toEqual(items.map((i) => i.name));
  expect(rendered.map((r) => r.name)).toEqual(["Skyvoya", "Canvasly", "Basketly"]);
  for (const [i, item] of items.entries()) {
    expect(rendered[i]!.href, item.slug).toBe(item.detailUrl ?? item.liveUrl);
    expect(rendered[i]!.meta).toBe(`${item.role} · ${item.year}`.toUpperCase());
    expect(rendered[i]!.summary).toBe(item.summary);
  }
  expect(items.find((i) => i.slug === "canvasly")!.detailUrl).toBeNull();
  expect(items.some((i) => i.slug === "tripwell")).toBe(false);
  await expect(slot(page, "projects-count")).toHaveText(`Showing ${items.length} projects`);
});

test("[PRJ-069] a project off the homepage leaves the list; with no shown project /projects answers 404 no-store", async ({
  page,
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db.update(project).set({ showOnHomepage: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ status: "draft" }).where(eq(project.slug, "basketly"));
  await revalidateProjects(api);
  await openList(page);
  await expect(page.locator('[data-slot="project-card"] h2')).toHaveText(["Skyvoya", "Canvasly"]);
  await db.update(project).set({ showOnHomepage: false });
  await revalidateProjects(api);
  const res = await request.get(LIST);
  expect(res.status()).toBe(404);
  expect(res.headers()["cache-control"]).toMatch(/no-store/);
});

test("[PRJ-064] at 390 the list page never scrolls sideways, even with a long title", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390");
  await openList(page);
  await expectNoHorizontalOverflow(page, slot(page, "projects-page-title"));
});

test("[PRJ-086] the list page passes axe in Light and Dark", async ({ page }, info) => {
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
