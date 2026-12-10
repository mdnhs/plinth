import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type APIRequestContext, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  openFixture,
  seedPublicExperience,
  type PublicFixture,
} from "../support/experience-public";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { blogPost, blogPostSlugRedirect } from "../../src/server/db/schema";
import { SAMPLE_BLOG_POSTS, seedSample } from "../../src/server/db/seed-sample";
import { revalidateBlog } from "../fixtures/blog/public";
import { pageOnlyChunks } from "../support/blog-public";

// RTE-010: the Tiptap editor is loaded lazily (next/dynamic, ssr: false) and only where it is rendered, so no
// public page ships editor code. Runs against the production server, once (desktop-1440).
const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "production bundle check runs once");

// The public routes built so far: home, the Experience list and a detail page (published roles are seeded).
// /about, /privacy and /terms are checked the same way in e2e/pages/legal.spec.ts `[PGS-113]` (they need the pages fixture).
const PUBLIC_ROUTES = ["/", "/experience", "/experience/kestrel-labs"];
// BLG-038, BLG-088: the blog list and a post page (the sample posts are seeded).
const BLOG_ROUTES = ["/blog", `/blog/${SAMPLE_BLOG_POSTS[0]!.slug}`];

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

test.beforeAll(async ({ playwright }, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
  await dbLock.acquire();
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  await seedPublicExperience(fx, figmaRoles("detail"));
  // An empty blog table gets the sample posts from the sample seed. After the Experience fixture, which removes every
  // post at integration (2026-12-08) so its own pages show only their section.
  await fx.db.delete(blogPostSlugRedirect);
  await fx.db.delete(blogPost);
  await seedSample(fx.db);
  await revalidateBlog(fx);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicExperience(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

// prosemirror-view writes this class name on a focused editor; Tiptap and ProseMirror code carries it.
const EDITOR_MARKER = "ProseMirror-focused";
const CHUNK = /\/_next\/static\/chunks\/[^"'\\\s)]+\.js/g;

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith(".js")) yield path;
  }
}

test("[RTE-010] the build contains the editor chunk (control for the check below)", async ({}, testInfo) => {
  onlyOnce(testInfo);
  const withEditor = [...walk(".next/static/chunks")].filter((f) =>
    readFileSync(f, "utf8").includes(EDITOR_MARKER),
  );
  expect(withEditor.length).toBeGreaterThan(0);
});

async function expectNoEditorCode(request: APIRequestContext, route: string) {
  const res = await request.get(route);
  expect(res.status()).toBe(200);
  const html = await res.text();
  const chunks = [...new Set(html.match(CHUNK) ?? [])];
  expect(chunks.length).toBeGreaterThan(0);
  for (const chunk of chunks) {
    const body = await (await request.get(chunk)).text();
    expect(body.includes(EDITOR_MARKER), chunk).toBe(false);
    expect(/@tiptap|prosemirror-(view|state|model)/.test(body), chunk).toBe(false);
  }
}

for (const route of PUBLIC_ROUTES) {
  test(`[RTE-010] no Tiptap code is in the JavaScript of ${route}`, async ({
    request,
  }, testInfo) => {
    onlyOnce(testInfo);
    test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
    await expectNoEditorCode(request, route);
  });
}

for (const route of BLOG_ROUTES) {
  test(`[BLG-038] no Tiptap code is in the JavaScript of ${route}`, async ({
    request,
  }, testInfo) => {
    onlyOnce(testInfo);
    test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
    await expectNoEditorCode(request, route);
  });
}

test("[BLG-088] the blog pages ship no editor code; the post page's own client code is the copy-link island under 3 KB gzip", async ({}, testInfo) => {
  onlyOnce(testInfo);
  const manifest = (page: string) =>
    `.next/server/app/(site)/${page}/page_client-reference-manifest.js`;
  const post = pageOnlyChunks(manifest("blog/[slug]"), "[project]/src/app/(site)/blog/[slug]/page");
  const list = pageOnlyChunks(manifest("blog"), "[project]/src/app/(site)/blog/page");
  for (const { chunk, text } of [...post, ...list]) {
    expect(text.includes(EDITOR_MARKER), chunk).toBe(false);
    expect(/@tiptap|prosemirror-(view|state|model)/.test(text), chunk).toBe(false);
  }
  // Beyond the shared site layout, the post page loads only the copy-link island (the cover and the row thumbnails
  // use the R2 image loader, which the layout already ships).
  const postBytes = post.reduce((sum, c) => sum + c.gzip, 0);
  const describe = (c: { chunk: string; gzip: number; text: string }) =>
    `${c.chunk} ${c.gzip} B (copy-link: ${c.text.includes("share-copy")}, list island: ${c.text.includes("blog-page-older")}, nuqs: ${c.text.includes("nuqs")})`;
  // Soft, so the list figure below is reported too when this budget fails.
  expect.soft(postBytes, post.map(describe).join(", ")).toBeLessThan(3 * 1024);
  // The list island (chips and pagination): measured and recorded in docs/testing.md.
  const listBytes = list.reduce((sum, c) => sum + c.gzip, 0);
  testInfo.annotations.push({
    type: "blog-island-gzip",
    description: `post ${postBytes} B, list ${listBytes} B`,
  });
  expect(listBytes, list.map(describe).join(", ")).toBeLessThan(20 * 1024);
});
