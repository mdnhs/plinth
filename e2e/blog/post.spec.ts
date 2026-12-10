import { countWords } from "../../src/features/blog/lib/format";
import { toPlainText } from "../../src/shared/lib/rich-text/plain-text";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page } from "@playwright/test";
import { blogPost } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { copiedToastFigma } from "../../src/features/blog/components/public/blog-public.figma";
import type { RichTextDoc } from "../../src/shared/lib/rich-text/types";
import {
  adminPosts,
  clearPublicBlog,
  FIRST,
  revalidateBlog,
  SAMPLE,
  seedPublicBlog,
} from "../fixtures/blog/public";
import {
  dark,
  light,
  openPost,
  renderedRows,
  slot,
  strictPost,
  violet,
  widthOf,
} from "../support/blog-public";
import { e2eDbLock } from "../support/db-lock";
import {
  E2E_MEDIA_BASE,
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
  await seedPublicBlog(fx!, { drawnArticle: true });
  await serveE2eMedia(page);
});

const openFirst = (page: Page) => openPost(page, FIRST.slug);

test("[BLG-068] the post page matches the Figma header, article, share row and More posts at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openFirst(page);
  await strictPost(page, w, light);
  await expect(slot(page, "post-back")).toHaveAttribute("href", "/blog");
  await expect(slot(page, "post-meta")).toHaveText(
    "Nov 12, 2026  ·  6 min read  ·  Design Systems",
    {
      useInnerText: false,
    },
  );
  await expect(slot(page, "post-title")).toHaveText(FIRST.title);
  await expect(slot(page, "post-lead")).toHaveText(FIRST.excerpt);
  await expect(slot(page, "post-author")).toContainText("Alex Rivera");
  const cover = slot(page, "post-cover").locator("img");
  await expect(cover).not.toHaveAttribute("loading", "lazy");
  expect(await cover.getAttribute("srcset")).toContain("-w1600.webp");
  expect(await cover.getAttribute("sizes")).toContain("830px");
  const article = slot(page, "post-article");
  await expect(article.locator("h2")).toHaveText("Why tokens first");
  await expect(article.locator("ul > li")).toHaveCount(3);
  await expect(article.locator("blockquote")).toHaveCount(1);
  await expectPageStripes(page, w);
});

test("[BLG-068] the post page matches the Figma frame pixels below the navbar", async ({
  page,
}) => {
  await openFirst(page);
  await expectScreenshotMatchesFigma(page.locator("main"), "blog-post-page", {
    maskImages: true,
    maskElements: [
      ...(await stripeMasks(page)),
      ...(await navbarMasks(page)),
      // Figma draws an avatar photo; the e2e owner has none (initials).
      slot(page, "post-author").locator('[data-slot="avatar"]'),
      // Chrome breaks the 2-line title one word earlier than Figma ("…and" / "Tailwind"); the title's font, size
      // and box are checked by the strict layer.
      slot(page, "post-title"),
      // More posts: the frames draw the next posts by date, BLG-070 picks those sharing the first tag (OD-199), so the
      // row texts differ; the rows' boxes are compared, their text lines (full-width boxes) are masked.
      ...(await slot(page, "more-posts-rows").locator("h3, p").all()),
    ],
    cornerCap: 28,
    // The two 16px share arrows and the two 20px row arrows.
    iconBudget: 30,
  });
});

test("[BLG-087] the post page passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openFirst(page);
  await setPageTheme(page, "dark", "green");
  await strictPost(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictPost(page, w, violet);
});

test("[BLG-069] Copy link copies the canonical URL and shows Link copied (clipboard granted)", async ({
  page,
  context,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: prodOrigin });
  await openFirst(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(slot(page, "share-copied")).toContainText("Link copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `${prodOrigin}/blog/${FIRST.slug}`,
  );
  await expectMatchesFigma(
    slot(page, "share-copied").locator('[role="status"]'),
    copiedToastFigma.toast,
    light,
  );
  await expect(slot(page, "share-copied")).toHaveCount(0, { timeout: 4000 });
});

test("[BLG-069] a refused clipboard selects the URL in a field; Share on LinkedIn opens share-offsite in a new tab", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new DOMException("denied", "NotAllowedError")) },
      configurable: true,
    });
  });
  await openFirst(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  const field = page.getByRole("textbox", { name: "Post link" });
  await expect(field).toHaveValue(`${prodOrigin}/blog/${FIRST.slug}`);
  expect(
    await field.evaluate(
      (el: HTMLInputElement) => el.selectionStart === 0 && el.selectionEnd === el.value.length,
    ),
  ).toBe(true);
  const linkedIn = page.getByRole("link", { name: "Share on LinkedIn" });
  await expect(linkedIn).toHaveAttribute(
    "href",
    `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${prodOrigin}/blog/${FIRST.slug}`)}`,
  );
  await expect(linkedIn).toHaveAttribute("target", "_blank");
  await expect(linkedIn).toHaveAttribute("rel", "noopener noreferrer");
  await expect(linkedIn).toHaveAccessibleDescription("Opens in a new tab");
});

test("[BLG-070] More posts shows the posts sharing the first tag (newest first), then the newest others; none without others", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await openFirst(page);
  const section = page.getByRole("region", { name: "More posts" });
  // The first post's topic is Design Systems: RBAC (Aug 20) and the TypeScript migration (Jul 09) share it.
  const sharing = SAMPLE.slice(1)
    .filter((p) => p.tags.includes("Design Systems"))
    .map((p) => p.title);
  await expect(section.locator("h3")).toHaveText(sharing.slice(0, 2));
  await expect(section.getByRole("link", { name: /View all/ })).toHaveCount(0);
  // The Konva post's topic (Performance) is shared by "Cutting initial page load", then the newest other.
  await openPost(page, SAMPLE[5]!.slug);
  await expect(page.getByRole("region", { name: "More posts" }).locator("h3")).toHaveText([
    SAMPLE[2]!.title,
    SAMPLE[0]!.title,
  ]);
  // One public post only: no More posts section.
  await fx!.db.delete(blogPost).where(eq(blogPost.pinned, false));
  await revalidateBlog(fx!);
  await openFirst(page);
  await expect(page.getByRole("region", { name: "More posts" })).toHaveCount(0);
});

test("[BLG-022] the rendered post page equals GET /api/blog/:slug (title, meta, tags, More posts)", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  await openFirst(page);
  // The public API, as a reader calls it (not the owner fixture's client, whose request budget the seeding spends).
  const res = await page.request.get(`${prodOrigin}/api/blog/${FIRST.slug}`);
  expect(res.ok()).toBe(true);
  // `GET /api/blog/:slug` answers the post itself (BLG-021).
  const post = (await res.json()) as {
    title: string;
    excerpt: string;
    readingMinutes: number;
    tags: string[];
  };
  await expect(slot(page, "post-title")).toHaveText(post.title);
  await expect(slot(page, "post-lead")).toHaveText(post.excerpt);
  const meta = (await slot(page, "post-meta").textContent())!.split("  ·  ");
  expect(meta[1]).toBe(`${post.readingMinutes} min read`);
  expect(meta[2]).toBe(post.tags[0]);
  // More posts: each row equals that post's API answer.
  const rows = await renderedRows(slot(page, "more-posts-rows"));
  expect(rows).toHaveLength(2);
  for (const row of rows) {
    const answer = await page.request.get(`${prodOrigin}/api/${row.href!.slice(1)}`);
    expect(answer.ok(), `GET /api${row.href}: ${answer.status()}`).toBe(true);
    const other = await answer.json();
    expect(row.title).toBe(other.title);
    expect(row.excerpt).toBe(other.excerpt);
  }
});

test("[BLG-073] inline images have their sizes, external links open safely and code scrolls inside the column at 390", async ({
  page,
}, info) => {
  test.skip(widthOf(info) !== 390, "390");
  const body = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Read " },
          {
            type: "text",
            text: "the docs",
            marks: [{ type: "link", attrs: { href: "https://example.com/docs" } }],
          },
        ],
      },
      {
        type: "image",
        attrs: {
          src: "uploads/2026/e2e0f16e-0000-4000-8000-000000009001-w1600.webp",
          alt: "A diagram of the tokens",
          width: 1600,
          height: 900,
          decorative: false,
        },
      },
      {
        type: "codeBlock",
        attrs: { language: "ts" },
        content: [{ type: "text", text: `const tokens = ${"'x'.repeat(200) + ".repeat(6)}'end';` }],
      },
    ],
  } as unknown as RichTextDoc;
  await fx!.db.update(blogPost).set({ body }).where(eq(blogPost.slug, FIRST.slug));
  await revalidateBlog(fx!);
  await openFirst(page);
  const article = slot(page, "post-article");
  const img = article.locator("img");
  await expect(img).toHaveAttribute("alt", "A diagram of the tokens");
  await expect(img).toHaveAttribute("width", "1600");
  await expect(img).toHaveAttribute("height", "900");
  expect(await img.getAttribute("src")).toMatch(new RegExp(`^${E2E_MEDIA_BASE}/uploads/`));
  const link = article.getByRole("link", { name: "the docs" });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const pre = article.locator("pre");
  expect(await pre.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await pre.evaluate((el) => getComputedStyle(el).overflowX)).toMatch(/auto|scroll/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("[BLG-086] the post page passes axe in Light and Dark with one h1 and article headings from h2; a Bengali post renders unclipped", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openFirst(page);
  await expect(page.locator("h1")).toHaveCount(1);
  const levels = await slot(page, "post-article")
    .locator("h1, h2, h3, h4")
    .evaluateAll((els) => els.map((el) => el.tagName));
  expect(levels[0]).toBe("H2");
  expect(levels).not.toContain("H1");
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
  // A Bengali post: title and body unclipped, its words counted (BLG-011).
  const words = Array.from({ length: 260 }, () => "বাংলা").join(" ");
  const bengali = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
  } as unknown as RichTextDoc;
  const text = toPlainText(bengali, 100_000);
  await fx!.db
    .update(blogPost)
    .set({
      title: "ডিজাইন সিস্টেম তৈরির গল্প: টোকেন থেকে কম্পোনেন্ট",
      body: bengali,
      bodyText: text,
      wordCount: countWords(text),
    })
    .where(eq(blogPost.slug, FIRST.slug));
  await revalidateBlog(fx!);
  await setPageTheme(page, "light", "green");
  await openFirst(page);
  const title = slot(page, "post-title");
  expect(await title.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(slot(page, "post-meta")).toContainText("2 min read");
});

test("[BLG-044] the admin preview renders the draft with the public post components, Share and More posts disabled", async ({
  browser,
}, info) => {
  test.skip(widthOf(info) !== 1440, "once");
  const id = (await adminPosts(fx!.api)).find((p) => p.title === FIRST.title)!.id;
  const context = await browser.newContext({ storageState: await fx!.api.storageState() });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/blog/${id}/preview`);
  await expect(page.locator('[data-slot="blog-preview-banner"]')).toHaveText(
    "Preview · Not published",
  );
  const preview = slot(page, "blog-preview-page");
  await expect(preview.locator('[data-slot="post-header-inner"]')).toBeVisible();
  await expect(preview.locator('[data-slot="post-title"]')).toHaveText(FIRST.title);
  await expect(preview.locator('[data-slot="post-meta"]')).toContainText("Design Systems");
  await expect(preview.locator('[data-slot="post-article"] h2')).toHaveText("Why tokens first");
  await expect(preview.getByRole("button", { name: "Copy link" })).toBeDisabled();
  await expect(preview.getByRole("button", { name: "Share on LinkedIn" })).toBeDisabled();
  const more = preview.locator('[data-slot="more-posts"]');
  await expect(more).toHaveAttribute("inert", "");
  await expect(more.locator("h3")).toHaveCount(2);
  await context.close();
});

test("[BLG-088] the cover is the LCP image and the post page has no layout shift (CLS 0)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __lcp: string };
    w.__cls = 0;
    w.__lcp = "";
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!entry.hadRecentInput) w.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      const last = list.getEntries().at(-1) as PerformanceEntry & { element?: Element };
      w.__lcp = last?.element?.closest("[data-slot]")?.getAttribute("data-slot") ?? "";
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await openFirst(page);
  await expect(slot(page, "post-cover").locator("img")).toBeVisible();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 500))),
  );
  const { cls, lcp } = await page.evaluate(() => {
    const w = window as unknown as { __cls: number; __lcp: string };
    return { cls: w.__cls, lcp: w.__lcp };
  });
  expect(cls).toBe(0);
  expect(lcp).toBe("post-cover");
});
