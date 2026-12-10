import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { experience, experienceSlugRedirect } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { detailFigma } from "../../src/features/experience/components/public/experience-public.figma";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  HOME_INTRO,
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
const DETAIL = `${prodOrigin}/experience/kestrel-labs`;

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
  await seedPublicExperience(fx!, figmaRoles("detail"), HOME_INTRO);
  await serveE2eMedia(page);
});

async function openDetail(page: Page) {
  const res = await page.goto(DETAIL);
  expect(res?.status()).toBe(200);
  // A role published after the build streams in behind the prerendered shell on its first request.
  await expect(slot(page, "detail-header-inner")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function strictDetail(page: Page, w: 1920 | 1440 | 768 | 390, theme: E2eTheme) {
  const f = detailFigma(w);
  await expectMatchesFigma(slot(page, "detail-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "detail-back"), f.back, theme);
  await expectMatchesFigma(slot(page, "detail-title-block"), f.titleBlock, theme);
  await expectMatchesFigma(slot(page, "detail-logo"), f.logo, theme);
  await expectMatchesFigma(slot(page, "detail-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "detail-company"), f.company, theme);
  await expectMatchesFigma(slot(page, "detail-dates"), f.dates, theme);
  await expectMatchesFigma(slot(page, "detail-summary"), f.summary, theme);
  await expectMatchesFigma(slot(page, "detail-tag").first(), f.tag, theme);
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

test("[EXP-064] the detail page matches Figma at this width (strict layer)", async ({
  page,
}, info) => {
  await openDetail(page);
  await strictDetail(page, widthOf(info), light);
  await expectPageStripes(page, widthOf(info));
  await expect(slot(page, "detail-tag")).toHaveCount(8);
  await expect(slot(page, "detail-next-role")).toHaveText("Software Engineer");
  await expect(slot(page, "detail-next-link")).toHaveAttribute(
    "href",
    "/experience/halcyon-software",
  );
});

test("[EXP-064] the whole detail page above the footer matches the Figma frame pixels", async ({
  page,
}) => {
  await openDetail(page);
  // The frame is cut just above the footer rows (OD-109); the site footer's hatch divider stays (PGS-060).
  await hideFooterRows(page);
  await expectScreenshotMatchesFigma(page.locator("body"), "experience-detail-page", {
    maskImages: true,
    // List markers are ::marker boxes the text mask cannot reach (Figma draws them as text), as in rich-text.spec.
    maskElements: [
      ...(await navbarMasks(page)),
      page.locator('[data-slot="rich-text"] ul').first(),
      // Pill widths follow the text width, which Chrome and Figma set ~1px apart; the strict layer checks the pills.
      slot(page, "detail-tags"),
      slot(page, "detail-dates"),
      // OD-133: each Figma frame stretches its own hatch vector; the strips are checked by expectPageStripes.
      ...(await stripeMasks(page)),
    ],
    iconBudget: 20,
    cornerCap: 28,
  });
});

test("[EXP-087] the detail page passes the strict layer in Dark and in the violet accent", async ({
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

test("[EXP-065] the gallery shows two large and four small tiles, the cover chip and '+8 VIEW ALL'", async ({
  page,
}, info) => {
  test.skip(widthOf(info) === 390, "desktop and tablet grid");
  await openDetail(page);
  await expect(slot(page, "detail-gallery-count")).toContainText("14 photos");
  await expect(slot(page, "detail-gallery-tile")).toHaveCount(5);
  await expect(slot(page, "detail-gallery-chip")).toHaveText("SPRINT PLANNING · AUG 2026");
  await expect(slot(page, "detail-gallery-more")).toContainText("+8");
  // R2 variants of the gallery widths (480/960/1600), never the avatar widths.
  const src = await slot(page, "detail-gallery-tile").first().locator("img").getAttribute("src");
  expect(src).toMatch(/-w(480|960|1600)\.webp$/);
});

test("[EXP-065] at 390 the gallery is a scroll-snap carousel with '1 / N' and dots", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390");
  await openDetail(page);
  await expect(slot(page, "detail-gallery-slide")).toHaveCount(14);
  await expect(slot(page, "detail-gallery-count")).toContainText("1 / 14");
  await expect(slot(page, "detail-gallery-dots").locator("span")).toHaveCount(6);
  await slot(page, "detail-gallery-carousel").evaluate((el) => el.scrollTo({ left: 290 * 3 }));
  await expect(slot(page, "detail-gallery-count")).toContainText("4 / 14");
});

test("[EXP-007] an old slug answers 308 to the current URL with Cache-Control no-store", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "HTTP rule, once");
  const [row] = await fx!.db
    .select({ id: experience.id })
    .from(experience)
    .where(eq(experience.slug, "kestrel-labs"));
  await fx!.db
    .insert(experienceSlugRedirect)
    .values({ oldSlug: "kestrel-old", experienceId: row!.id });
  await revalidateExperience(fx!.api);
  const res = await request.get(`${prodOrigin}/experience/kestrel-old`, { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()["location"]).toMatch(/\/experience\/kestrel-labs$/);
  expect(res.headers()["cache-control"]).toMatch(/no-store/);
});

test("[EXP-069] details off, drafts and unknown slugs answer 404 and leave the sitemap", async ({
  page,
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "data rule, once");
  const { db, api } = fx!;
  await db
    .update(experience)
    .set({ showDetailsLink: false })
    .where(eq(experience.slug, "halcyon-software"));
  await db
    .update(experience)
    .set({ status: "draft" })
    .where(eq(experience.slug, "halcyon-software-2"));
  await revalidateExperience(api);
  expect((await request.get(`${prodOrigin}/experience/halcyon-software`)).status()).toBe(404);
  expect((await request.get(`${prodOrigin}/experience/halcyon-software-2`)).status()).toBe(404);
  expect((await request.get(`${prodOrigin}/experience/no-such-role`)).status()).toBe(404);
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(sitemap).toContain(`${prodOrigin}/experience/kestrel-labs`);
  expect(sitemap).not.toContain("/experience/halcyon-software");
  // The Next-role card skips the role without a details page (and there is no role after it).
  await openDetail(page);
  await expect(slot(page, "detail-next")).toHaveCount(0);
  // Its card on the list keeps no View Details link.
  await page.goto(`${prodOrigin}/experience`);
  await page.locator("button[aria-expanded]").nth(1).click();
  await expect(page.getByRole("link", { name: "View Details" })).toHaveCount(1);
});

test("[EXP-076] the sitemap lists /experience and every public detail URL", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  for (const path of [
    "/experience",
    "/experience/kestrel-labs",
    "/experience/halcyon-software",
    "/experience/halcyon-software-2",
  ])
    expect(sitemap).toContain(`<loc>${prodOrigin}${path}</loc>`);
});

test("[EXP-075] the detail page has its title, description, canonical URL and a share image", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await openDetail(page);
  await expect(page).toHaveTitle(/^Software Engineer at Kestrel Labs/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    figmaRoles()[0]!.summary,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", DETAIL);
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toMatch(/\/experience\/kestrel-labs\/opengraph-image/);
  const image = await page.request.get(og!);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
});

test("[EXP-068] a publish changes /, /experience and the detail page without a redeploy", async ({
  request,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const { api } = fx!;
  const list = await (await api.get(`${prodOrigin}/api/admin/experience`)).json();
  const id = (list.items as { id: string; slug: string }[]).find(
    (i) => i.slug === "kestrel-labs",
  )!.id;
  const role = await (await api.get(`${prodOrigin}/api/admin/experience/${id}`)).json();
  const paths = ["/", "/experience", "/experience/kestrel-labs"];
  const old = role.editing.summary as string;
  // Each page is rendered (and cached) with the old summary first, so only a revalidation can change it.
  const before = new Map<string, number>();
  for (const path of paths) {
    const html = await (await request.get(`${prodOrigin}${path}`)).text();
    expect(html, `${path} before`).toContain(old);
    before.set(path, html.split(old).length);
  }
  const summary = `Freshly published summary ${Date.now()}.`;
  const res = await api.post(`${prodOrigin}/api/admin/experience/${id}/publish`, {
    data: { version: role.version, experience: { ...role.editing, summary } },
  });
  expect(res.status(), await res.text()).toBe(200);
  for (const path of paths) {
    // A revalidated page may serve the stale copy once while it regenerates (integration: heavier pages): poll.
    await expect(async () => {
      const html = await (await request.get(`${prodOrigin}${path}`)).text();
      expect(html, path).toContain(summary);
      // The old summary also opens the role's details (DETAIL_DETAILS), so it appears once less, not never.
      expect(html.split(old).length, `${path} still shows the old summary`).toBeLessThan(
        before.get(path)!,
      );
    }).toPass({ timeout: 30_000 });
  }
});

test("[EXP-086] the detail page passes axe in Light and Dark", async ({ page }, info) => {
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
