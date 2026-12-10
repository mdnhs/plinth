import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { ne } from "drizzle-orm";
import { blogPost } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { bodyOf } from "../fixtures/blog/admin";
import {
  adminPosts,
  clearPublicBlog,
  FIRST,
  SAMPLE,
  seedPublicBlog,
} from "../fixtures/blog/public";
import { widthOf } from "../support/blog-public";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, serveE2eMedia, type PublicFixture } from "../support/experience-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

// BLG-071, BLG-072, BLG-008: writes through the admin API reach `/`, `/blog`, a post page and the navbar without a
// redeploy; each page is loaded BEFORE the write so a stale cached page exists, then reloaded until the change shows
// (bounded). Runs once (desktop-1440), serial.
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
  test.skip(widthOf(info) !== 1440, "publish-then-fetch runs once (desktop-1440)");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicBlog(fx!);
  await serveE2eMedia(page);
});

type Editing = Record<string, unknown> & { slug: string; title: string };
type AdminPostAnswer = { id: string; version: number; editing: Editing };

async function readPost(api: APIRequestContext, id: string): Promise<AdminPostAnswer> {
  const res = await api.get(`${prodOrigin}/api/admin/blog/${id}`);
  expect(res.ok(), `GET post: ${res.status()}`).toBe(true);
  return (await res.json()).post;
}

async function act(api: APIRequestContext, id: string, action: string, data: object = {}) {
  const post = await readPost(api, id);
  const res = await api.post(`${prodOrigin}/api/admin/blog/${id}/${action}`, {
    data: { version: post.version, ...data },
  });
  expect(res.ok(), `${action}: ${res.status()} ${await res.text()}`).toBe(true);
}

async function saveDraft(api: APIRequestContext, id: string, change: Partial<Editing>) {
  const post = await readPost(api, id);
  const res = await api.put(`${prodOrigin}/api/admin/blog/${id}/draft`, {
    data: { version: post.version, post: { ...post.editing, ...change } },
  });
  expect(res.ok(), `draft: ${res.status()} ${await res.text()}`).toBe(true);
}

/** A new draft with a title, excerpt and body, ready to publish. */
async function newDraft(
  api: APIRequestContext,
  title: string,
  slug: string,
  extra: Partial<Editing> = {},
) {
  const res = await api.post(`${prodOrigin}/api/admin/blog`);
  expect(res.status(), `create: ${await res.text()}`).toBe(201);
  const { post } = (await res.json()) as { post: AdminPostAnswer };
  await saveDraft(api, post.id, {
    title,
    slug,
    excerpt: `${title} excerpt.`,
    body: bodyOf(320, "fresh"),
    ...extra,
  });
  return post.id;
}

const idOf = async (title: string) =>
  (await adminPosts(fx!.api)).find((p) => p.title === title)!.id;

/** Reloads `url` until `check` passes (each reload a fresh request), at most `timeout` ms. */
async function reloadUntil(
  page: Page,
  url: string,
  check: () => Promise<boolean>,
  timeout = 30_000,
) {
  await expect
    .poll(
      async () => {
        await page.goto(url);
        return check();
      },
      { timeout, intervals: [500, 1000, 2000] },
    )
    .toBe(true);
}

const homeTitles = (page: Page) => page.locator("#blog h3").allTextContents();
const listTitles = (page: Page) =>
  page.locator('[data-slot="blog-list-rows"] h2').allTextContents();
const navHasBlog = async (page: Page) =>
  (await page.locator('[data-slot="home-navbar"] a[href="#blog"]').count()) > 0;

test("[BLG-071] a publish reaches /, /blog and the new post page without a redeploy (pages loaded first)", async ({
  page,
}) => {
  const title = "Fresh post about tokens";
  const id = await newDraft(fx!.api, title, "fresh-post-about-tokens");
  // Stale copies first.
  await page.goto(`${prodOrigin}/`);
  expect(await homeTitles(page)).not.toContain(title);
  await page.goto(`${prodOrigin}/blog`);
  expect(await listTitles(page)).not.toContain(title);
  expect((await page.goto(`${prodOrigin}/blog/fresh-post-about-tokens`))!.status()).toBe(404);
  await act(fx!.api, id, "publish");
  await reloadUntil(page, `${prodOrigin}/`, async () => (await homeTitles(page)).includes(title));
  await reloadUntil(page, `${prodOrigin}/blog`, async () => (await listTitles(page))[1] === title);
  const res = await page.goto(`${prodOrigin}/blog/fresh-post-about-tokens`);
  expect(res!.status()).toBe(200);
  await expect(page.locator('[data-slot="post-title"]')).toHaveText(title);
});

test("[BLG-071] unpublish, a published slug change (308) and delete reach every page", async ({
  page,
}) => {
  const first = SAMPLE[1]!;
  const id = await idOf(first.title);
  const oldUrl = `${prodOrigin}/blog/${first.slug}`;
  // Slug change of a published post: the old URL answers 308 to the new one (never cached).
  await page.goto(oldUrl);
  await page.goto(`${prodOrigin}/blog`);
  await saveDraft(fx!.api, id, { slug: "claude-code-and-mcp" });
  await act(fx!.api, id, "publish");
  const moved = await page.request.get(oldUrl, { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect(moved.headers()["location"]).toMatch(/\/blog\/claude-code-and-mcp$/);
  expect(moved.headers()["cache-control"]).toContain("no-store");
  await reloadUntil(
    page,
    `${prodOrigin}/blog`,
    async () => (await page.locator('a[href="/blog/claude-code-and-mcp"]').count()) > 0,
  );
  // Unpublish: gone from /, /blog and its page (404).
  await page.goto(`${prodOrigin}/`);
  await act(fx!.api, id, "unpublish");
  await reloadUntil(
    page,
    `${prodOrigin}/`,
    async () => !(await homeTitles(page)).includes(first.title),
  );
  await reloadUntil(
    page,
    `${prodOrigin}/blog`,
    async () => !(await listTitles(page)).includes(first.title),
  );
  expect((await page.request.get(`${prodOrigin}/blog/claude-code-and-mcp`)).status()).toBe(404);
  // Delete: a public post leaves every page.
  const third = SAMPLE[2]!;
  const thirdId = await idOf(third.title);
  await page.goto(`${prodOrigin}/blog/${third.slug}`);
  const post = (await adminPosts(fx!.api)).find((p) => p.id === thirdId)!;
  const res = await fx!.api.delete(`${prodOrigin}/api/admin/blog/${thirdId}`, {
    data: { version: post.version },
  });
  expect(res.ok()).toBe(true);
  expect((await page.request.get(`${prodOrigin}/blog/${third.slug}`)).status()).toBe(404);
  await reloadUntil(
    page,
    `${prodOrigin}/`,
    async () => !(await homeTitles(page)).includes(third.title),
  );
  await reloadUntil(
    page,
    `${prodOrigin}/blog`,
    async () => !(await listTitles(page)).includes(third.title),
  );
});

test("[BLG-071] a scheduled post comes due on /, /blog and its page without any write", async ({
  page,
}) => {
  test.setTimeout(6 * 60_000);
  const title = "Scheduled post about caching";
  const slug = "scheduled-post-about-caching";
  const id = await newDraft(fx!.api, title, slug);
  const at = new Date(Date.now() + 75_000);
  await act(fx!.api, id, "schedule", { at: at.toISOString() });
  // Before its time: nowhere (pages loaded and cached now).
  await page.goto(`${prodOrigin}/`);
  expect(await homeTitles(page)).not.toContain(title);
  await page.goto(`${prodOrigin}/blog`);
  expect(await listTitles(page)).not.toContain(title);
  expect((await page.request.get(`${prodOrigin}/blog/${slug}`)).status()).toBe(404);
  // After its time: the proxy passes at once; the cached pages follow within their cacheLife (>= 60 s).
  await expect
    .poll(async () => (await page.request.get(`${prodOrigin}/blog/${slug}`)).status(), {
      timeout: 150_000,
      intervals: [5000],
    })
    .toBe(200);
  // The route is a partially prerendered shell: a 200 alone does not prove the post rendered (a notFound() inside the
  // Suspense also streams after the 200), so the page must show the post. Its cached view may still say "missing"
  // for up to its cacheLife (>= 60 s, OD-189).
  await reloadUntil(
    page,
    `${prodOrigin}/blog/${slug}`,
    async () =>
      (await page.locator('[data-slot="post-title"]').count()) > 0 &&
      (await page.locator('[data-slot="post-title"]').textContent()) === title,
    180_000,
  );
  await reloadUntil(
    page,
    `${prodOrigin}/blog`,
    async () => (await listTitles(page)).includes(title),
    180_000,
  );
  await reloadUntil(
    page,
    `${prodOrigin}/`,
    async () => (await homeTitles(page)).includes(title),
    180_000,
  );
});

test("[BLG-072] drafts and future posts render nowhere; a due post everywhere; Show on homepage off only leaves the home section", async ({
  page,
}) => {
  const now = Date.now();
  await seedPublicBlog(fx!, {
    noOlder: true,
    extra: [
      { slug: "a-draft-post", title: "A draft post", status: "draft", tags: ["Design Systems"] },
      {
        slug: "a-future-post",
        title: "A future post",
        status: "scheduled",
        at: new Date(now + 864e5),
        tags: ["Design Systems"],
      },
      {
        slug: "a-due-post",
        title: "A due post",
        status: "scheduled",
        at: new Date(now - 60_000),
        tags: ["Design Systems"],
      },
      {
        slug: "a-home-hidden-post",
        title: "A home-hidden post",
        status: "published",
        at: new Date(now - 30_000),
        showOnHomepage: false,
      },
    ],
  });
  // The fixture's writes revalidate the public reads; a page may serve the stale copy once while it regenerates
  // (integration: heavier pages), so the first read is polled.
  let home: string[] = [];
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    home = await homeTitles(page);
    expect(home).toEqual([FIRST.title, "A due post", SAMPLE[1]!.title]);
  }).toPass({ timeout: 30_000 });
  expect(await navHasBlog(page)).toBe(true);
  let list: string[] = [];
  await expect(async () => {
    await page.goto(`${prodOrigin}/blog`);
    list = await listTitles(page);
    expect(list.slice(0, 3)).toEqual([FIRST.title, "A home-hidden post", "A due post"]);
  }).toPass({ timeout: 30_000 });
  for (const hidden of ["A draft post", "A future post"]) {
    expect(home).not.toContain(hidden);
    expect(list).not.toContain(hidden);
  }
  // More posts of the first post (topic Design Systems): the due post first, never the draft or the future one.
  await page.goto(`${prodOrigin}/blog/${FIRST.slug}`);
  // The post renders per request inside a streamed Suspense boundary: wait for More posts before reading it.
  const moreRows = page.getByRole("region", { name: "More posts" }).locator("h3");
  await expect(moreRows.first()).toHaveText("A due post");
  const more = await moreRows.allTextContents();
  expect(more).not.toContain("A draft post");
  expect(more).not.toContain("A future post");
  for (const slug of ["a-draft-post", "a-future-post"])
    expect((await page.request.get(`${prodOrigin}/blog/${slug}`)).status(), slug).toBe(404);
  // A 200 alone could be the streamed shell with a notFound() inside: the post itself must render.
  for (const [slug, title] of [
    ["a-due-post", "A due post"],
    ["a-home-hidden-post", "A home-hidden post"],
  ] as const) {
    const res = await page.goto(`${prodOrigin}/blog/${slug}`);
    expect(res!.status(), slug).toBe(200);
    await expect(page.locator('[data-slot="post-title"]'), slug).toHaveText(title);
  }
});

test("[BLG-008] the home section, navbar link, /blog, post page, More posts and the proxy drop a deleted post and show a due one", async ({
  page,
}) => {
  // Only one post on the home page, then it is deleted: no section and no navbar link.
  await seedPublicBlog(fx!, { noOlder: true });
  const { db, api } = fx!;
  await db.update(blogPost).set({ showOnHomepage: false }).where(ne(blogPost.slug, FIRST.slug));
  await act(api, await idOf(SAMPLE[5]!.title), "publish");
  await page.goto(`${prodOrigin}/`);
  expect(await navHasBlog(page)).toBe(true);
  const id = await idOf(FIRST.title);
  const post = (await adminPosts(api)).find((p) => p.id === id)!;
  expect(
    (
      await api.delete(`${prodOrigin}/api/admin/blog/${id}`, { data: { version: post.version } })
    ).ok(),
  ).toBe(true);
  await reloadUntil(
    page,
    `${prodOrigin}/`,
    async () => (await page.locator("#blog").count()) === 0,
  );
  expect(await navHasBlog(page)).toBe(false);
  expect((await page.request.get(`${prodOrigin}/blog/${FIRST.slug}`)).status()).toBe(404);
  await page.goto(`${prodOrigin}/blog`);
  expect(await listTitles(page)).not.toContain(FIRST.title);
  await page.goto(`${prodOrigin}/blog/${SAMPLE[3]!.slug}`);
  const others = page.getByRole("region", { name: "More posts" }).locator("h3");
  await expect(others.first()).toBeVisible();
  expect(await others.allTextContents()).not.toContain(FIRST.title);
});
