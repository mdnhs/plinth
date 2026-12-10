import { expect, test } from "@playwright/test";
import { blogPost } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { clearPublicBlog, revalidateBlog, SAMPLE, seedPublicBlog } from "../fixtures/blog/public";
import { dark, light, openHome, slot, strictHome, violet, widthOf } from "../support/blog-public";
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
import { rowFigma } from "../../src/features/blog/components/public/blog-public.figma";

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

const sectionRows = (page: import("@playwright/test").Page) =>
  page.locator('#blog [data-slot="blog-section-rows"] a');

test("[BLG-060] the home page renders the Blog section at its layout position with id blog and a navbar link", async ({
  page,
}) => {
  await openHome(page);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
  );
  expect(order).toEqual(["hero", "blog"]);
  await expect(page.locator("section#blog")).toHaveClass(/scroll-mt-14/);
  await expect(page.locator("#blog h2").first()).toHaveText("Blog");
  await expect(page.locator("#blog").getByRole("link", { name: "View all posts" })).toHaveAttribute(
    "href",
    "/blog",
  );
  expect(await page.locator('[data-slot="home-navbar"] a[href="#blog"]').count()).toBeGreaterThan(
    0,
  );
});

test("[BLG-060] no Blog section and no navbar link with the section hidden or no post on the home page", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await seedPublicBlog(fx!, { section: { visible: false } });
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#blog")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#blog"]')).toHaveCount(0);
  // Visible again, but every post off the home page: still no section.
  await seedPublicBlog(fx!);
  const { db } = fx!;
  await db.update(blogPost).set({ showOnHomepage: false });
  await revalidateBlog(fx!);
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#blog")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#blog"]')).toHaveCount(0);
});

test("[BLG-061] the home Blog rows match the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openHome(page);
  await strictHome(page, w, light);
  await expect(sectionRows(page)).toHaveCount(3);
  if (w === 390)
    expect(
      await page
        .locator('#blog [data-slot="section-header"] h2')
        .evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]),
    ).toEqual(["24px", "700"]);
  await expectPageStripes(page, w);
});

test("[BLG-061] the home Blog header and content rows match the Figma pixels", async ({ page }) => {
  await openHome(page);
  const masks = await stripeMasks(page);
  await expectScreenshotMatchesFigma(slot(page, "blog-header-row"), "blog-home-header", {
    maskElements: masks,
    iconBudget: 24,
  });
  await expectScreenshotMatchesFigma(slot(page, "blog-content-row"), "blog-home-content", {
    maskElements: masks,
    // Three 20px arrow-up-right-01 icons (Figma vectors on half pixels).
    iconBudget: 30,
  });
});

test("[BLG-087] the home section passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictHome(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictHome(page, w, violet);
});

test("[BLG-062] each row shows the meta, title and excerpt and is one link named by the title", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openHome(page);
  const first = SAMPLE[0]!;
  const link = page.getByRole("link", {
    name: new RegExp(`^${first.title.replace(/[/]/g, "\\/")}`),
  });
  await expect(link).toHaveAttribute("href", `/blog/${first.slug}`);
  await expect(link.locator("p").first()).toHaveText("Nov 12, 2026  ·  6 min read", {
    useInnerText: false,
  });
  await expect(link.locator("h3")).toHaveText(first.title);
  await expect(link.locator("p").nth(1)).toHaveText(first.excerpt);
  // One line with an ellipsis from 768; two lines then an ellipsis at 390 (the stacked row).
  // Heading/H3 sets 24px lines (Bricolage 20 at its normal line height, the drawn 24 / 48 boxes of `60:377` / `65:2238`).
  const lines = await link
    .locator("h3")
    .evaluate((el) => Math.round(el.getBoundingClientRect().height / 24));
  expect(lines).toBe(w === 390 ? 2 : 1);
  // A long title (`58:394` look) never wraps past the drawn lines.
  await page.locator(`#blog a[href="/blog/${first.slug}"] h3`).evaluate((el) => {
    el.textContent = "A very long title ".repeat(12);
  });
  // Located by its href: the edited title no longer names the link.
  const height = (await page.locator(`#blog a[href="/blog/${first.slug}"]`).boundingBox())!.height;
  expect(Math.round(height)).toBe(rowFigma(w).row.height);
});

test("[BLG-063] hovering or focusing a row shows the tilted cover thumbnail on a mouse (strict and Figma 146:8706)", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "1440 (146:8706)");
  await openHome(page);
  // `146:8706` draws the second row hovered.
  const row = sectionRows(page).nth(1);
  const thumb = row.locator('[data-slot="thumbnail"]');
  await expect(thumb).toHaveCSS("opacity", "0");
  // The box at rest (unrotated): the hover state rotates it 3deg, which grows its bounding box.
  await expectMatchesFigma(
    thumb,
    { width: 208, height: 139, radius: 14, border: { width: 1, color: "border" }, shadow: "lg" },
    light,
  );
  await row.hover();
  await expect(thumb).toHaveCSS("opacity", "1");
  await expect(thumb.locator("img")).toHaveAttribute("alt", "");
  await expect(thumb).toHaveAttribute("aria-hidden", "true");
  // The 208px thumbnail: the browser picks the `-w480` variant from the R2 `srcset` (the `src` fallback is the largest).
  await expect
    .poll(() => thumb.locator("img").evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain("-w480.webp");
  const f = rowFigma(1440);
  await expectMatchesFigma(
    row,
    { ...f.row, padding: [20, 12, 20, 12], background: "muted" },
    light,
  );

  // The drawn hover frame `146:8706`, cut to its three rows (830x345), the second one hovered.
  await expectScreenshotMatchesFigma(slot(page, "blog-section-rows"), "blog-hover", {
    maskImages: true,
    imagePad: 24,
    iconBudget: 40,
  });
  // Keyboard focus shows the same state.
  await page.mouse.move(0, 0);
  await row.focus();
  await expect(thumb).toHaveCSS("opacity", "1");
});

test("[BLG-063] touch devices never show the thumbnail and a post without a cover has none", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390 (touch)");
  await openHome(page);
  const thumbs = page.locator('#blog [data-slot="thumbnail"]');
  for (const thumb of await thumbs.all()) await expect(thumb).toBeHidden();
  const { db } = fx!;
  await db.update(blogPost).set({ coverKey: null, coverVariants: [] });
  await revalidateBlog(fx!);
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
  await expect(async () => {
    await openHome(page);
    await expect(page.locator('#blog [data-slot="thumbnail"]')).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
});
