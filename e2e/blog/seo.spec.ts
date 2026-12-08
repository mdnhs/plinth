import { eq } from "drizzle-orm";
import { expect, test, type Page } from "@playwright/test";
import { blogPost, profile } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { SAMPLE_BLOG_SECTION } from "../../src/server/db/seed-sample";
import {
  clearPublicBlog,
  FIRST,
  revalidateBlog,
  SAMPLE,
  seedPublicBlog,
} from "../fixtures/blog/public";
import { widthOf } from "../support/blog-public";
import { e2eDbLock } from "../support/db-lock";
import { E2E_MEDIA_BASE, openFixture, type PublicFixture } from "../support/experience-public";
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
test.beforeEach(async ({}, info) => {
  test.skip(widthOf(info) !== 1440, "SEO checks run once (desktop-1440)");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicBlog(fx!);
});

const POST = `${prodOrigin}/blog/${FIRST.slug}`;

async function open(page: Page, url: string) {
  const res = await page.goto(url);
  expect(res?.status(), url).toBe(200);
}

async function expectPngAt(page: Page, url: string) {
  const image = await page.request.get(url);
  expect(image.status(), url).toBe(200);
  expect(image.headers()["content-type"], url).toBe("image/png");
}

const ogImage = (page: Page) =>
  page.locator('meta[property="og:image"]').first().getAttribute("content");
const jsonLd = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) => nodes.map((n) => JSON.parse(n.textContent ?? "{}")));

test("[BLG-075] /blog has the Blog title, the list intro, the canonical /blog for every view and a share image", async ({
  page,
}) => {
  for (const query of ["", "?tag=performance&page=2"]) {
    await open(page, `${prodOrigin}/blog${query}`);
    await expect(page).toHaveTitle(/^Blog/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      SAMPLE_BLOG_SECTION.listIntro,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${prodOrigin}/blog`,
    );
  }
  const og = await ogImage(page);
  expect(og).toMatch(/\/blog\/opengraph-image/);
  await expectPngAt(page, og!);
});

test("[BLG-075] a post falls back to '<Title> · <Full name>' and the excerpt, an article with its date and tags, and a generated share image", async ({
  page,
}) => {
  const [owner] = await fx!.db.select({ fullName: profile.fullName }).from(profile).limit(1);
  await open(page, POST);
  await expect(page).toHaveTitle(`${FIRST.title} · ${owner!.fullName}`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", FIRST.excerpt);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", POST);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
  await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute(
    "content",
    new Date(FIRST.publishedAt).toISOString(),
  );
  await expect(page.locator('meta[property="article:tag"]')).toHaveAttribute(
    "content",
    FIRST.tags[0]!,
  );
  const og = await ogImage(page);
  expect(og).toMatch(new RegExp(`/blog/${FIRST.slug}/opengraph-image`));
  await expectPngAt(page, og!);
});

test("[BLG-075] the meta title, meta description and an uploaded share image win over the fallbacks", async ({
  page,
}) => {
  const ogKey = "uploads/2026/e2e0f16e-0000-4000-8000-000000009998-og.webp";
  await fx!.db
    .update(blogPost)
    .set({
      metaTitle: "Design systems with shadcn/ui",
      metaDescription: "Tokens first, then variants.",
      ogImageKey: ogKey,
    })
    .where(eq(blogPost.slug, FIRST.slug));
  await revalidateBlog(fx!.api);
  await open(page, POST);
  await expect(page).toHaveTitle("Design systems with shadcn/ui");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Tokens first, then variants.",
  );
  expect(await ogImage(page)).toBe(`${E2E_MEDIA_BASE}/${ogKey}`);
});

test("[BLG-075] the share image of an unknown, draft or not-yet-due slug answers 404, as the page", async ({
  page,
}) => {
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
    ],
  });
  await open(page, POST);
  const og = (await ogImage(page))!;
  for (const slug of ["no-such-post", "a-draft-post", "a-future-post"]) {
    const url = og.replace(`/blog/${FIRST.slug}/`, `/blog/${slug}/`);
    expect((await page.request.get(url)).status(), slug).toBe(404);
    expect((await page.request.get(`${prodOrigin}/blog/${slug}`)).status(), slug).toBe(404);
  }
});

test("[BLG-076] a post renders one BlogPosting and /blog one Blog with page 1; none with Structured data off", async ({
  page,
}) => {
  const [owner] = await fx!.db.select({ fullName: profile.fullName }).from(profile).limit(1);
  await open(page, POST);
  const posts = (await jsonLd(page)).filter((b) => b["@type"] === "BlogPosting");
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({
    "@context": "https://schema.org",
    headline: FIRST.title,
    description: FIRST.excerpt,
    url: POST,
    image: `${E2E_MEDIA_BASE}/${FIRST.coverKey}`,
    datePublished: new Date(FIRST.publishedAt).toISOString(),
    keywords: FIRST.tags.join(", "),
    author: { "@type": "Person", name: owner!.fullName, url: prodOrigin },
  });
  expect(posts[0].wordCount).toBeGreaterThan(1000);
  expect(typeof posts[0].dateModified).toBe("string");

  await open(page, `${prodOrigin}/blog`);
  const blogs = (await jsonLd(page)).filter((b) => b["@type"] === "Blog");
  expect(blogs).toHaveLength(1);
  expect((blogs[0].blogPost as { url: string }[]).map((p) => p.url)).toEqual(
    SAMPLE.map((p) => `${prodOrigin}/blog/${p.slug}`),
  );

  await seedPublicBlog(fx!, { structuredData: false });
  for (const url of [POST, `${prodOrigin}/blog`]) {
    await open(page, url);
    const types = (await jsonLd(page)).map((b) => b["@type"]);
    expect(types).not.toContain("BlogPosting");
    expect(types).not.toContain("Blog");
  }
});

test("[BLG-008] JSON-LD and the sitemap list a due scheduled post and never a draft, a future or a deleted post", async ({
  page,
  request,
}) => {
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
      { slug: "a-due-post", title: "A due post", status: "scheduled", at: new Date(now - 60_000) },
      {
        slug: "a-deleted-post",
        title: "A deleted post",
        status: "published",
        at: new Date(now - 90_000),
      },
    ],
  });
  const deleted = await fx!.db
    .select({ id: blogPost.id, version: blogPost.version })
    .from(blogPost)
    .where(eq(blogPost.slug, "a-deleted-post"));
  const res = await fx!.api.delete(`${prodOrigin}/api/admin/blog/${deleted[0]!.id}`, {
    data: { version: deleted[0]!.version },
  });
  expect(res.ok()).toBe(true);
  await open(page, `${prodOrigin}/blog`);
  const urls = (
    (await jsonLd(page)).find((b) => b["@type"] === "Blog")!.blogPost as {
      url: string;
    }[]
  ).map((p) => p.url);
  expect(urls).toContain(`${prodOrigin}/blog/a-due-post`);
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(sitemap).toContain(`<loc>${prodOrigin}/blog/a-due-post</loc>`);
  expect(sitemap).toContain(`<loc>${prodOrigin}/blog</loc>`);
  for (const slug of ["a-draft-post", "a-future-post", "a-deleted-post"]) {
    expect(urls).not.toContain(`${prodOrigin}/blog/${slug}`);
    expect(sitemap).not.toContain(`/blog/${slug}<`);
  }
  await open(page, `${prodOrigin}/blog/a-due-post`);
  expect((await jsonLd(page)).filter((b) => b["@type"] === "BlogPosting")).toHaveLength(1);
});
