import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { profile, project, siteSettings } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  E2E_MEDIA_BASE,
  openFixture,
  serveE2eMedia,
  type PublicFixture,
} from "../support/experience-public";
import {
  clearPublicProjects,
  figmaProjects,
  PROJECTS_LIST_INTRO,
  revalidateProjects,
  seedPublicProjects,
} from "../support/projects-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

/*
 * SEO and integrations of the Projects slice (PRJ-075..PRJ-078, PRJ-080) against the production server: page
 * metadata, share images, JSON-LD, sitemap, the admin SEO rule and the hero proof stat. Data rules: once, at 1440.
 */

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const DETAIL = `${prodOrigin}/projects/skyvoya`;
const once = (info: TestInfo) => test.skip(info.project.name !== "desktop-1440", "once, at 1440");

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
  once(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicProjects(fx!, figmaProjects("detail"), PROJECTS_LIST_INTRO);
  await serveE2eMedia(page);
});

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

test("[PRJ-075] /projects has the Projects title, the section intro as description, a canonical URL and a share image", async ({
  page,
}) => {
  await open(page, `${prodOrigin}/projects`);
  await expect(page).toHaveTitle(/^Projects/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    PROJECTS_LIST_INTRO,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${prodOrigin}/projects`,
  );
  const og = await ogImage(page);
  expect(og).toMatch(/\/projects\/opengraph-image/);
  await expectPngAt(page, og!);
});

test("[PRJ-075] a detail page falls back to '<Name> — <Role>' and the summary, with a canonical URL and a generated share image", async ({
  page,
}) => {
  const skyvoya = figmaProjects("detail")[0]!;
  await open(page, DETAIL);
  await expect(page).toHaveTitle(/^Skyvoya — Frontend lead/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    skyvoya.summary,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", DETAIL);
  const og = await ogImage(page);
  expect(og).toMatch(/\/projects\/skyvoya\/opengraph-image/);
  await expectPngAt(page, og!);
});

test("[PRJ-075] the meta title, meta description and an uploaded share image win over the fallbacks", async ({
  page,
}) => {
  const { db, api } = fx!;
  const ogKey = "uploads/2026/e2e0f16e-0000-4000-8000-000000009999-og.webp";
  await db
    .update(project)
    .set({
      metaTitle: "Skyvoya booking case study",
      metaDescription: "How an accessible airline booking site was rebuilt.",
      ogImageKey: ogKey,
    })
    .where(eq(project.slug, "skyvoya"));
  await revalidateProjects(api);
  await open(page, DETAIL);
  await expect(page).toHaveTitle(/^Skyvoya booking case study/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "How an accessible airline booking site was rebuilt.",
  );
  // The uploaded image is the page's og:image itself (its bytes are served by `opengraph-image` too: unit test).
  expect(await ogImage(page)).toBe(`${E2E_MEDIA_BASE}/${ogKey}`);
});

test("[PRJ-069] the share image of an unknown, draft or case-study-off slug answers 404, as the page", async ({
  page,
}) => {
  const { db, api } = fx!;
  await open(page, DETAIL);
  const og = (await ogImage(page))!;
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ status: "draft" }).where(eq(project.slug, "canvasly"));
  await revalidateProjects(api);
  for (const slug of ["no-such-project", "tripwell", "canvasly"]) {
    const res = await page.request.get(og.replace("/projects/skyvoya/", `/projects/${slug}/`));
    expect(res.status(), slug).toBe(404);
  }
  await expectPngAt(page, og);
});

test("[PRJ-075] after a published rename or a case study turned off, the share images follow without a redeploy", async ({
  page,
}) => {
  const { api } = fx!;
  const list = await (await api.get(`${prodOrigin}/api/admin/projects`)).json();
  const idOf = (slug: string) =>
    (list.items as { id: string; slug: string }[]).find((i) => i.slug === slug)!.id;
  await open(page, DETAIL);
  const og = (await ogImage(page))!;
  const ogOf = (slug: string) => og.replace("/projects/skyvoya/", `/projects/${slug}/`);
  // Each share image is rendered (and cached) first, so only a revalidation can change it.
  const before = await page.request.get(og);
  expect(before.status()).toBe(200);
  const oldBytes = await before.body();
  // Tripwell's image was a 404 in the previous test (case study off) and must follow the reseed at once.
  const status = async (url: string) => (await page.request.get(url)).status();
  expect(await status(ogOf("tripwell"))).toBe(200);

  const publish = async (id: string, change: Record<string, unknown>) => {
    const item = await (await api.get(`${prodOrigin}/api/admin/projects/${id}`)).json();
    const res = await api.post(`${prodOrigin}/api/admin/projects/${id}/publish`, {
      data: { version: item.version, project: { ...item.editing, ...change } },
    });
    expect(res.status(), await res.text()).toBe(200);
  };
  await publish(idOf("skyvoya"), { slug: "skyvoya-air", name: "Skyvoya Air" });
  await publish(idOf("tripwell"), { showCaseStudy: false });

  // A revalidated route may serve the stale copy once while it regenerates (integration: heavier pages): poll.
  await expect(async () => {
    expect(await status(og), "old slug").toBe(404);
    const renamed = await page.request.get(ogOf("skyvoya-air"));
    expect(renamed.status(), "new slug").toBe(200);
    expect(renamed.headers()["content-type"]).toBe("image/png");
    // The generated card now carries the new name, not the cached old card.
    expect(Buffer.compare(await renamed.body(), oldBytes)).not.toBe(0);
    expect(await status(ogOf("tripwell")), "case study off").toBe(404);
  }).toPass({ timeout: 30_000 });
});

test("[PRJ-076] a detail page renders one CreativeWork with the project fields and the profile Person", async ({
  page,
}) => {
  const skyvoya = figmaProjects("detail")[0]!;
  const [owner] = await fx!.db.select({ fullName: profile.fullName }).from(profile).limit(1);
  await open(page, DETAIL);
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) => nodes.map((n) => JSON.parse(n.textContent ?? "{}")));
  const works = blocks.filter((b) => b["@type"] === "CreativeWork");
  expect(works).toHaveLength(1);
  const [work] = works;
  expect(work).toMatchObject({
    "@context": "https://schema.org",
    name: "Skyvoya",
    description: skyvoya.summary,
    url: DETAIL,
    dateCreated: "2025",
    keywords: skyvoya.stack.join(", "),
    author: { "@type": "Person", name: owner!.fullName, url: prodOrigin },
  });
  expect(work.image).toBe(`${E2E_MEDIA_BASE}/${skyvoya.coverKey}`);
});

test("[PRJ-077] the sitemap lists /projects and every public detail URL, and drops hidden ones", async ({
  request,
}) => {
  const { db, api } = fx!;
  let sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  for (const path of [
    "/projects",
    "/projects/skyvoya",
    "/projects/tripwell",
    "/projects/canvasly",
    "/projects/basketly",
  ])
    expect(sitemap).toContain(`<loc>${prodOrigin}${path}</loc>`);
  // Case study off or a draft: no detail URL. Nothing shown on the homepage: no /projects either.
  await db.update(project).set({ showCaseStudy: false }).where(eq(project.slug, "tripwell"));
  await db.update(project).set({ status: "draft" }).where(eq(project.slug, "canvasly"));
  await db.update(project).set({ showOnHomepage: false });
  await revalidateProjects(api);
  // A revalidated route may serve the stale copy once while it regenerates (integration: heavier pages): poll.
  await expect(async () => {
    sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
    expect(sitemap).not.toContain(`<loc>${prodOrigin}/projects</loc>`);
    expect(sitemap).not.toContain("/projects/tripwell");
    expect(sitemap).not.toContain("/projects/canvasly");
    expect(sitemap).toContain(`<loc>${prodOrigin}/projects/skyvoya</loc>`);
  }).toPass({ timeout: 30_000 });
});

test("[PRJ-078] the admin SEO page reports the project pages without a meta description as an error", async ({
  browser,
}) => {
  const { db, api } = fx!;
  await db.update(project).set({ metaDescription: "Written." }).where(eq(project.slug, "basketly"));
  // The dashboard shows a stored "Run SEO check" result when there is one; clear it to read the live rules.
  await db
    .update(siteSettings)
    .set({ seoCheckAt: null, seoCheckResult: null })
    .where(eq(siteSettings.id, 1));
  await revalidateProjects(api);
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/seo`);
  const row = page
    .locator('[data-slot="seo-issue-row"]')
    .filter({ hasText: "3 project pages have no meta description" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Skyvoya, Tripwell, Canvasly.");
  // Figma `2088:16715` draws this issue on the destructive tile.
  await expect(row.locator("span[aria-hidden]").first()).toHaveClass(/text-destructive/);
  await expect(row.getByRole("link", { name: "Write descriptions" })).toHaveAttribute(
    "href",
    "/admin/projects",
  );
  await context.close();
});

test("[PRJ-080] the hero shows 'featured case studies' for featured public case studies, hidden at 0", async ({
  page,
}) => {
  const { db, api } = fx!;
  const stat = () =>
    page.locator('[data-slot="hero-proof-stat"]').filter({ hasText: "featured case studies" });
  await db.update(project).set({ featured: true }).where(eq(project.slug, "tripwell"));
  // Featured but without a case study: not counted.
  await db
    .update(project)
    .set({ featured: true, showCaseStudy: false })
    .where(eq(project.slug, "canvasly"));
  await revalidateProjects(api);
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: heavier page): poll.
  await expect(async () => {
    await open(page, `${prodOrigin}/`);
    await expect(stat().locator("dd")).toHaveText("2", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await db.update(project).set({ featured: false });
  await revalidateProjects(api);
  await expect(async () => {
    await open(page, `${prodOrigin}/`);
    await expect(stat()).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
});
