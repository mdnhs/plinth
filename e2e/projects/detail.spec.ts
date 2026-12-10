import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { project, projectSlugRedirect } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  detailFigma,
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
  figmaProjects,
  PROJECTS_HOME_INTRO,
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
const DETAIL = `${prodOrigin}/projects/skyvoya`;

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
  await seedPublicProjects(fx!, figmaProjects("detail"), PROJECTS_HOME_INTRO);
  await serveE2eMedia(page);
});

async function openDetail(page: Page, url = DETAIL) {
  const res = await page.goto(url);
  expect(res?.status()).toBe(200);
  // A project published after the build streams in behind the prerendered shell on its first request.
  await expect(slot(page, "detail-header-inner")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictDetail(page: Page, w: Width, theme: E2eTheme) {
  const f = detailFigma(w);
  await expectMatchesFigma(slot(page, "detail-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "detail-back"), f.back, theme);
  await expectMatchesFigma(slot(page, "detail-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "detail-summary"), f.summary, theme);
  await expectMatchesFigma(slot(page, "detail-meta"), f.meta, theme);
  const item = slot(page, "detail-meta-item").first();
  await expectMatchesFigma(item, f.metaItem, theme);
  await expectMatchesFigma(item.locator("dt"), f.metaKey, theme);
  await expectMatchesFigma(item.locator("dd"), f.metaValue, theme);
  await expectMatchesFigma(slot(page, "detail-actions"), f.actions, theme);
  await expectMatchesFigma(slot(page, "detail-visit"), f.visit, theme);
  await expectMatchesFigma(slot(page, "detail-next-project"), f.nextProject, theme);
  // 134 in Figma, whose text box rounds "Next project" up a fraction of a pixel: within 1px.
  const next = (await slot(page, "detail-next-project").boundingBox())!;
  expect(Math.abs(next.width - 134), `Next project width ${next.width}`).toBeLessThanOrEqual(1);
  await expectMatchesFigma(slot(page, "detail-hero-inner"), f.heroInner, theme);
  await expectMatchesFigma(slot(page, "detail-hero-image"), f.hero, theme);
  await expectMatchesFigma(slot(page, "detail-body-inner"), f.bodyInner, theme);
  await expectMatchesFigma(slot(page, "detail-gallery"), f.gallery, theme);
  if (w === 390) {
    await expectMatchesFigma(slot(page, "detail-gallery-slide").first(), f.slide, theme);
  } else {
    await expectMatchesFigma(slot(page, "detail-gallery-tile").first(), f.tileLarge, theme);
    await expectMatchesFigma(slot(page, "detail-gallery-tile").nth(2), f.tileSmall, theme);
    await expectMatchesFigma(slot(page, "detail-gallery-chip"), f.chip, theme);
    await expectMatchesFigma(slot(page, "detail-gallery-more"), f.tileSmall, theme);
  }
  await expectMatchesFigma(slot(page, "detail-next"), f.next, theme);
  await expectMatchesFigma(slot(page, "detail-next-link"), f.nextButton, theme);
}

test("[PRJ-066] the detail page matches Figma at this width (strict layer)", async ({
  page,
}, info) => {
  await openDetail(page);
  await strictDetail(page, widthOf(info), light);
  await expectPageStripes(page, widthOf(info));
  await expect(slot(page, "detail-meta-item")).toHaveText([
    "skyvoya.app (opens in a new tab)WEBSITE",
    "Next.js · Tailwind CSS +2STACK",
    "+25% user engagementIMPACT",
  ]);
  await expect(slot(page, "detail-next-name")).toHaveText("Tripwell");
  await expect(slot(page, "detail-next-link")).toHaveAttribute("href", "/projects/tripwell");
  await expect(slot(page, "detail-next-project")).toHaveAttribute("href", "/projects/tripwell");
  await expect(slot(page, "detail-visit")).toHaveAttribute("href", "https://skyvoya.app");
  await expect(slot(page, "detail-visit")).toHaveAttribute("target", "_blank");
  await expect(slot(page, "detail-source")).toHaveCount(0);
  const src = await slot(page, "detail-hero-image").locator("img").getAttribute("src");
  expect(src).toMatch(/-w1600\.webp$/);
});

test("[PRJ-066] the whole detail page above the footer matches the Figma frame pixels", async ({
  page,
}) => {
  await openDetail(page);
  // The frame is cut just above the footer rows (OD-109); the site footer's hatch divider stays (PGS-060).
  await hideFooterRows(page);
  await expectScreenshotMatchesFigma(page.locator("body"), "projects-detail-page", {
    maskImages: true,
    maskElements: [
      ...(await navbarMasks(page)),
      // List markers are ::marker boxes the text mask cannot reach (Figma draws them as text), as in rich-text.spec.
      ...(await page.locator('[data-slot="rich-text"] ul').all()),
      // OD-133: each Figma frame stretches its own hatch vector; the strips are checked by expectPageStripes.
      ...(await stripeMasks(page)),
    ],
    iconBudget: 40,
    cornerCap: 28,
  });
});

test("[PRJ-087] the detail page passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openDetail(page);
  await setPageTheme(page, "dark", "green");
  await strictDetail(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictDetail(page, w, { mode: "light", accent: "violet" });
});

test("[PRJ-066] the gallery shows two large and four small tiles, the cover chip and '+4 VIEW ALL'", async ({
  page,
}, info) => {
  test.skip(widthOf(info) === 390, "desktop and tablet grid");
  await openDetail(page);
  await expect(slot(page, "detail-gallery-count")).toContainText("10 photos");
  await expect(slot(page, "detail-gallery-tile")).toHaveCount(5);
  await expect(slot(page, "detail-gallery-chip")).toHaveText("FLIGHT SEARCH · HOME");
  await expect(slot(page, "detail-gallery-more")).toContainText("+4");
});

test("[PRJ-066] at 390 the gallery is a scroll-snap carousel with '1 / N' and dots", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390");
  await openDetail(page);
  await expect(slot(page, "detail-gallery-slide")).toHaveCount(10);
  await expect(slot(page, "detail-gallery-count")).toContainText("1 / 10");
  await expect(slot(page, "detail-gallery-dots").locator("span")).toHaveCount(6);
});

test("[PRJ-066] a repo URL adds the Source code button; empty meta columns are left out", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  await fx!.db
    .update(project)
    .set({ repoUrl: "https://github.com/example/skyvoya", impact: "" })
    .where(eq(project.slug, "skyvoya"));
  await revalidateProjects(fx!.api);
  await openDetail(page);
  await expect(slot(page, "detail-source")).toHaveAttribute(
    "href",
    "https://github.com/example/skyvoya",
  );
  await expect(page.locator('[data-slot="detail-actions"] a')).toHaveCount(3);
  await expect(slot(page, "detail-meta").locator("dt")).toHaveText(["WEBSITE", "STACK"]);
});

test("[PRJ-068] the Next project skips a project without a case study; the last one has no Next", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "tripwell"));
  await revalidateProjects(api);
  await openDetail(page);
  await expect(slot(page, "detail-next-name")).toHaveText("Canvasly");
  await openDetail(page, `${prodOrigin}/projects/basketly`);
  await expect(slot(page, "detail-next")).toHaveCount(0);
  await expect(slot(page, "detail-next-project")).toHaveCount(0);
});

test("[PRJ-008] an old slug answers 308 to the current URL with Cache-Control no-store", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "HTTP rule, once");
  const [row] = await fx!.db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.slug, "skyvoya"));
  await fx!.db.insert(projectSlugRedirect).values({ oldSlug: "skyvoya-old", projectId: row!.id });
  await revalidateProjects(fx!.api);
  const res = await request.get(`${prodOrigin}/projects/skyvoya-old`, { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()["location"]).toMatch(/\/projects\/skyvoya$/);
  expect(res.headers()["cache-control"]).toMatch(/no-store/);
  const api = await request.get(`${prodOrigin}/api/projects/skyvoya-old`, { maxRedirects: 0 });
  expect(api.status()).toBe(308);
  expect(api.headers()["cache-control"]).toMatch(/no-store/);
});

test("[PRJ-069] case study off, drafts and unknown slugs answer 404 no-store and leave the sitemap", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ status: "draft" }).where(eq(project.slug, "canvasly"));
  await revalidateProjects(api);
  for (const slug of ["tripwell", "canvasly", "no-such-project"]) {
    const res = await request.get(`${prodOrigin}/projects/${slug}`);
    expect(res.status(), slug).toBe(404);
    expect(res.headers()["cache-control"], slug).toMatch(/no-store/);
  }
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(sitemap).toContain(`${prodOrigin}/projects/skyvoya`);
  expect(sitemap).not.toContain("/projects/tripwell");
  expect(sitemap).not.toContain("/projects/canvasly");
});

test("[PRJ-070] a publish changes /, /projects and the detail page without a redeploy", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const { api } = fx!;
  const list = await (await api.get(`${prodOrigin}/api/admin/projects`)).json();
  const id = (list.items as { id: string; slug: string }[]).find((i) => i.slug === "skyvoya")!.id;
  const item = await (await api.get(`${prodOrigin}/api/admin/projects/${id}`)).json();
  const paths = ["/", "/projects", "/projects/skyvoya"];
  const old = item.editing.summary as string;
  // Each page is rendered (and cached) with the old summary first, so only a revalidation can change it.
  for (const path of paths) {
    const html = await (await request.get(`${prodOrigin}${path}`)).text();
    expect(html, `${path} before`).toContain(old);
  }
  const summary = `Freshly published summary ${Date.now()}.`;
  const res = await api.post(`${prodOrigin}/api/admin/projects/${id}/publish`, {
    data: { version: item.version, project: { ...item.editing, summary } },
  });
  expect(res.status(), await res.text()).toBe(200);
  for (const path of paths) {
    // A revalidated page may serve the stale copy once while it regenerates (integration: heavier pages): poll.
    await expect(async () => {
      const html = await (await request.get(`${prodOrigin}${path}`)).text();
      expect(html, path).toContain(summary);
      expect(html, `${path} still shows the old summary`).not.toContain(old);
    }).toPass({ timeout: 30_000 });
  }
});

test("[PRJ-066] at 390 the detail page never scrolls sideways, even with a long name", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390");
  await openDetail(page);
  await expectNoHorizontalOverflow(page, slot(page, "detail-title"));
});

test("[PRJ-086] the detail page passes axe in Light and Dark", async ({ page }, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openDetail(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});
