import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  emptyFigma,
  skeletonFigma,
} from "../../src/features/blog/components/public/blog-public.figma";
import {
  clearPublicBlog,
  OLDER,
  publicList,
  SAMPLE,
  seedPublicBlog,
} from "../fixtures/blog/public";
import {
  dark,
  light,
  openList,
  renderedRows,
  slot,
  strictList,
  violet,
  widthOf,
} from "../support/blog-public";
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
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicBlog(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicBlog(fx!);
  await serveE2eMedia(page);
});

const listTitles = (page: Page) => slot(page, "blog-list-rows").locator("h2").allTextContents();
const chips = (page: Page) => page.getByRole("group", { name: "Filter posts by topic" });

test("[BLG-064] /blog matches the Figma header, chips, rows and pagination at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openList(page);
  await strictList(page, w, light);
  await expect(slot(page, "blog-page-title")).toHaveText("Blog");
  await expect(chips(page).getByRole("button")).toHaveText([
    "All",
    "Design Systems",
    "AI & Agents",
    "Performance",
    "Next.js",
  ]);
  // 390: the chips wrap to a second line as drawn (`65:4822`: Performance and Next.js below).
  const tops = await slot(page, "blog-filter-chip").evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(w === 390 ? 2 : 1);
  await expectPageStripes(page, w);
});

test("[BLG-064] /blog matches the Figma frame pixels below the navbar", async ({ page }) => {
  await openList(page);
  await expectScreenshotMatchesFigma(page.locator("main"), "blog-list-page", {
    maskImages: true,
    maskElements: [
      ...(await stripeMasks(page)),
      // Chip widths follow the text width (Chrome and Figma set it ~1px apart); the strict layer checks the chips.
      slot(page, "blog-filter"),
    ],
    cornerCap: 28,
    // Six 20px row arrows and the two 16px pagination arrows.
    iconBudget: 30,
  });
});

test("[BLG-087] /blog passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openList(page);
  await setPageTheme(page, "dark", "green");
  await strictList(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictList(page, w, violet);
  // The active chip follows the theme's primary (strict above); the focus ring follows the accent.
  await slot(page, "blog-filter-chip").nth(1).focus();
  const ring = await slot(page, "blog-filter-chip")
    .nth(1)
    .evaluate((el) => getComputedStyle(el).boxShadow);
  await setPageTheme(page, "light", "green");
  await slot(page, "blog-filter-chip").nth(1).focus();
  expect(
    await slot(page, "blog-filter-chip")
      .nth(1)
      .evaluate((el) => getComputedStyle(el).boxShadow),
  ).not.toBe(ring);
});

test("[BLG-065] chips set ?tag= (replace) and reset the page; Older pushes ?page=; the back button returns", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await openList(page);
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await page.getByRole("link", { name: "Older" }).click();
  await expect(page).toHaveURL(/\/blog\?page=2$/);
  expect(await listTitles(page)).toEqual([OLDER.title]);
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(slot(page, "blog-page-older")).toHaveAttribute("aria-disabled", "true");
  await page.goBack();
  await expect(page).toHaveURL(/\/blog$/);
  expect(await listTitles(page)).toHaveLength(6);
  // A chip replaces the history entry and starts at page 1.
  await page.getByRole("link", { name: "Older" }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  const ds = chips(page).getByRole("button", { name: "Design Systems" });
  await ds.click();
  await expect(page).toHaveURL(/\/blog\?tag=design-systems$/);
  await expect(ds).toHaveAttribute("aria-pressed", "true");
  expect(await listTitles(page)).toEqual(
    SAMPLE.filter((p) => p.tags.includes("Design Systems")).map((p) => p.title),
  );
  await expect(slot(page, "blog-pagination")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/blog$/);
});

test("[BLG-065] a direct load applies ?tag= and ?page=; an unknown tag shows All, a page past the end the last page", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await openList(page, "?tag=performance");
  await expect(chips(page).getByRole("button", { name: "Performance" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await listTitles(page)).toEqual(
    SAMPLE.filter((p) => p.tags.includes("Performance")).map((p) => p.title),
  );
  await openList(page, "?tag=nope&page=9");
  await expect(chips(page).getByRole("button", { name: "All" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  expect(await listTitles(page)).toEqual([OLDER.title]);
});

test("[BLG-065] without JavaScript Older and Newer are plain links to the prerendered page", async ({
  browser,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/blog`);
  const older = page.getByRole("link", { name: "Older" });
  await expect(older).toHaveAttribute("href", "/blog?page=2");
  await older.click();
  await expect(page).toHaveURL(/\/blog\?page=2$/);
  // The prerendered page answers 200; the query applies once JavaScript runs.
  await expect(page.locator("main")).toBeVisible();
  await context.close();
});

test("[BLG-022] the rendered /blog rows equal GET /api/blog (page 1, page 2 and a tag), with hidden posts in the fixture", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const now = Date.now();
  await seedPublicBlog(fx!, {
    extra: [
      { slug: "a-draft-post", title: "A draft post", status: "draft" },
      {
        slug: "a-future-post",
        title: "A future post",
        status: "scheduled",
        at: new Date(now + 864e5),
      },
      {
        slug: "a-due-post",
        title: "A due scheduled post",
        status: "scheduled",
        at: new Date(now - 60_000),
        tags: ["Design Systems"],
      },
      {
        slug: "a-home-hidden-post",
        title: "A home-hidden post",
        status: "published",
        at: new Date(now - 120_000),
        showOnHomepage: false,
      },
    ],
  });
  for (const query of ["", "?page=2", "?tag=design-systems"]) {
    await openList(page, query);
    const api = await publicList(fx!.api, query);
    const rows = await renderedRows(slot(page, "blog-list-rows"));
    expect(rows.map((r) => r.href)).toEqual(
      (api.posts as { slug: string }[]).map((p) => `/blog/${p.slug}`),
    );
    expect(rows.map((r) => r.title)).toEqual(
      (api.posts as { title: string }[]).map((p) => p.title),
    );
    expect(rows.map((r) => r.excerpt)).toEqual(
      (api.posts as { excerpt: string }[]).map((p) => p.excerpt),
    );
    expect(rows.map((r) => r.meta.split("  ·  ")[1])).toEqual(
      (api.posts as { readingMinutes: number }[]).map((p) => `${p.readingMinutes} min read`),
    );
    if (api.pageCount > 1)
      await expect(slot(page, "blog-page-label")).toHaveText(
        `Page ${api.page} of ${api.pageCount}`,
      );
    const titles = rows.map((r) => r.title);
    expect(titles).not.toContain("A draft post");
    expect(titles).not.toContain("A future post");
  }
  // The due post and the home-hidden post are on /blog (page 1 of All, newest first after the pin).
  await openList(page);
  const first = await listTitles(page);
  expect(first).toContain("A due scheduled post");
  expect(first).toContain("A home-hidden post");
});

test("[BLG-066] with no public post /blog answers 200 with the header, no chips, the empty state and noindex", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicBlog(fx!, { empty: true });
  const res = await page.goto(`${prodOrigin}/blog`);
  expect(res!.status()).toBe(200);
  await expect(slot(page, "blog-page-title")).toHaveText("Blog");
  await expect(slot(page, "blog-filter")).toHaveCount(0);
  await expect(page.getByText("No posts yet")).toBeVisible();
  expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
  const card = slot(page, "blog-empty");
  for (const theme of w === 1440 ? [light, dark] : [light]) {
    await expectMatchesFigma(card, emptyFigma.card, theme);
    await expectMatchesFigma(slot(page, "blog-empty-icon"), emptyFigma.badge, theme);
    await expectMatchesFigma(slot(page, "blog-empty-title"), emptyFigma.title, theme);
    await expectMatchesFigma(slot(page, "blog-empty-description"), emptyFigma.description, theme);
  }
  await expect(card).toHaveCSS("border-top-style", "dashed");
  if (w === 1440) {
    await setPageTheme(page, "light", "green");
    await expectScreenshotMatchesFigma(card, "blog-empty", { iconBudget: 30, extraBudget: 400 });
  }
  // The home page skips the section and its link.
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#blog")).toHaveCount(0);
});

test("[BLG-067] the loading rows show while /blog loads after a client navigation (strict layer)", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  // Registered before the page loads. The "View all posts" link keeps Next's default prefetch (the app is unchanged);
  // the test refuses every prefetch of /blog instead (a finished prefetch of the static page would skip the loading
  // state) and holds the navigation's own RSC answer, so the loading boundary stays on screen until released. Matched:
  // `/blog?_rsc=…`, `/blog.rsc`, the Next 16 segment prefetches `/blog.segments/….segment.rsc`, and any /blog request
  // sent with the `rsc` or a `next-router-*prefetch` header. The document request for /blog passes untouched.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === "/blog" || url.pathname.startsWith("/blog."),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = request.headers();
      const prefetch =
        "next-router-prefetch" in headers ||
        "next-router-segment-prefetch" in headers ||
        url.pathname.startsWith("/blog.segments/");
      const rsc =
        prefetch ||
        "rsc" in headers ||
        url.searchParams.has("_rsc") ||
        url.pathname.endsWith(".rsc");
      if (!rsc) return route.continue();
      if (prefetch) return route.abort();
      await held;
      await route.continue();
    },
  );
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#blog")).toBeVisible();
  await page.locator("#blog").getByRole("link", { name: "View all posts" }).click();
  const skeleton = slot(page, "blog-skeleton");
  await expect(skeleton).toBeVisible();
  await expect(slot(page, "blog-skeleton-row")).toHaveCount(6);
  await expect(page.getByRole("main", { name: "Loading posts" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  for (const theme of [light, dark]) {
    await expectMatchesFigma(slot(page, "blog-skeleton-row").first(), skeletonFigma.row, theme);
    await expectMatchesFigma(slot(page, "blog-skeleton-title").first(), skeletonFigma.bar, theme);
  }
  release();
  await expect(slot(page, "blog-page-title")).toBeVisible();
});

test("[BLG-086] /blog and the empty state pass axe in Light and Dark; the list is labelled rows and a Pagination nav", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  for (const empty of [false, true]) {
    await seedPublicBlog(fx!, { empty });
    await openList(page);
    if (!empty) {
      const list = page.getByRole("list", { name: "Posts" });
      await expect(list.getByRole("article")).toHaveCount(6);
      await expect(list.getByRole("heading", { level: 2 })).toHaveCount(6);
      const nav = page.getByRole("navigation", { name: "Pagination" });
      await expect(nav.getByRole("link")).toHaveCount(2);
      await expect(nav.getByText("Page 1 of 2")).toBeVisible();
    }
    for (const mode of ["light", "dark"] as const) {
      await setPageTheme(page, mode, "green");
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();
      expect(violations, `axe ${mode} ${empty ? "empty" : "list"}`).toEqual([]);
    }
  }
});
