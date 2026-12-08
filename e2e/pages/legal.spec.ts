import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import type { PublicPageKey } from "../../src/features/pages/components/public/page-public.figma";
import type { Width } from "../../src/features/pages/components/public/site-footer.figma";
import { sitePages } from "../../src/server/db/schema";
import { SAMPLE_PAGES } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  serveE2eMedia,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  blockLines,
  blockTexts,
  blocks,
  clearPublicPages,
  contentFields,
  footerParts,
  savePage,
  expectPageOffsets,
  seedPublicPages,
  strictPage,
  stripeBoxMasks,
} from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * `/privacy` and `/terms` (PGS-022, PGS-072, PGS-090..PGS-093, PGS-110, PGS-112, PGS-113) against the production
 * server on the test branch: the Figma header and body rows at the four widths (strict and pixel layers) with the sample
 * pages of `seed-sample.ts` (the drawn copy, "Nov 24, 2026"), and the data, status, head, accessibility and budget
 * rules once at 1440 (390 for the mobile rules).
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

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
const only = (info: TestInfo, w: Width) => test.skip(widthOf(info) !== w, `rule checked at ${w}`);
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };
const LEGAL = ["privacy", "terms"] as const;
const sampleOf = (key: PublicPageKey) => SAMPLE_PAGES.find((p) => p.key === key)!;
const PATH: Record<PublicPageKey, string> = {
  about: "/about",
  privacy: "/privacy",
  terms: "/terms",
};

test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

test.beforeEach(() => {
  test.skip(!!notReady, notReady);
});

// The API allows 120 requests a minute per client: tests that change the data mark the fixture dirty.
let dirty = true;
async function fresh() {
  if (!dirty) return;
  await seedPublicPages(fx!);
  dirty = false;
}
const changes = () => {
  dirty = true;
};

const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

async function open(page: Page, path: string) {
  await serveE2eMedia(page);
  const res = await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  return res;
}

/** Re-reads `path` until `check` passes (the cached page follows a save within a few requests). */
async function eventually(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await check();
  }).toPass({ timeout: 30_000 });
}

for (const key of LEGAL) {
  test(`[PGS-090] ${PATH[key]} matches the Figma rows at each width (strict layer, Light) with the drawn offsets`, async ({
    page,
  }, info) => {
    await fresh();
    const res = await open(page, PATH[key]);
    expect(res!.status()).toBe(200);
    const w = widthOf(info);
    await strictPage(page, key, w, light);
    await expectPageOffsets(page, key, w);
  });

  test(`[PGS-112] ${PATH[key]} passes the strict layer in Dark and the violet accent`, async ({
    page,
  }, info) => {
    const w = widthOf(info);
    test.skip(w !== 1440 && w !== 390, "Dark and violet at 1440 and 390");
    await fresh();
    await open(page, PATH[key]);
    await strictPage(page, key, w, dark);
    await strictPage(page, key, w, violet);
  });

  test(`[PGS-090] the ${PATH[key]} header and body match the Figma pixels`, async ({ page }) => {
    await fresh();
    await open(page, PATH[key]);
    await expectScreenshotMatchesFigma(slot(page, "page-header-row"), `pages-${key}-header`, {
      maskElements: [...(await stripeBoxMasks(page))],
    });
    await expectScreenshotMatchesFigma(slot(page, "page-body-row"), `pages-${key}-body`, {
      maskElements: [
        ...(await stripeBoxMasks(page)),
        // Figma draws list markers as text; Chrome as ::marker boxes the text mask cannot reach (rich-text.spec).
        ...(await slot(page, "page-rich-text").locator("ul").all()),
      ],
    });
  });
}

test("[PGS-090] the legal pages show the drawn copy, the last-updated date and the body from the data", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  for (const key of LEGAL) {
    const sample = sampleOf(key);
    await open(page, PATH[key]);
    await expect(slot(page, "page-home-link")).toHaveAttribute("href", "/");
    await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveCount(1);
    await expect(slot(page, "page-last-updated")).toHaveText("Last updated · Nov 24, 2026");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(sample.title);
    await expect(slot(page, "page-intro")).toHaveText(sample.intro);
    await expect(blockLines(page)).toHaveText(blockTexts(sample.body));
    await expect(slot(page, "home-top-bar")).toHaveCount(1);
    await expect(footerParts(page).footer).toHaveCount(1);
  }
});

test("[PGS-091] an SEO-only save keeps the shown date; a body save shows today's UTC date", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page, "/terms");
  await expect(slot(page, "page-last-updated")).toHaveText("Last updated · Nov 24, 2026");
  await savePage(fx!.api, "terms", (pg) => ({
    ...contentFields(pg),
    metaDescription: "The rules of this site.",
    indexed: false,
  }));
  await eventually(page, "/terms", async () => {
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "The rules of this site.",
    );
  });
  await expect(slot(page, "page-last-updated")).toHaveText("Last updated · Nov 24, 2026");
  await savePage(fx!.api, "terms", (pg) => ({
    ...contentFields(pg),
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "New terms." }] }],
    },
  }));
  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  await eventually(page, "/terms", async () => {
    await expect(blockLines(page)).toHaveText(["New terms."]);
    await expect(slot(page, "page-last-updated")).toHaveText(`Last updated · ${today}`);
  });
});

test("[PGS-072] hiding a cached legal page answers 404 on the next request, showing it answers 200 again", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  // Loaded first, so a cached 200 page exists before the write.
  expect((await open(page, "/privacy"))!.status()).toBe(200);
  await savePage(fx!.api, "privacy", (pg) => ({ ...contentFields(pg), visible: false }));
  const hidden = await page.goto("/privacy");
  expect(hidden!.status()).toBe(404);
  await expect(slot(page, "not-found-title")).toBeVisible();
  // The API and the footer agree (PGS-008 consumers).
  expect((await page.request.get(`${prodOrigin}/api/pages/privacy`)).status()).toBe(404);
  await savePage(fx!.api, "privacy", (pg) => ({ ...contentFields(pg), visible: true }));
  const shown = await page.goto("/privacy");
  expect(shown!.status()).toBe(200);
  await eventually(page, "/privacy", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy Policy");
  });
  // A page with no stored row (the rows deleted) is not public either: a missing row is not public (PGS-008).
  await fx!.db.delete(sitePages);
  expect((await page.goto("/terms"))!.status()).toBe(404);
});

test("[PGS-093] the legal pages' head: title, description, canonical, and noindex while In Google is off", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  await open(page, "/privacy");
  await expect(page).toHaveTitle(/^Privacy Policy/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    sampleOf("privacy").intro,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/privacy$/);
  // The sample Privacy page is "Hidden from Google" (2089:16736).
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await open(page, "/terms");
  await expect(page).toHaveTitle(/^Terms/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    sampleOf("terms").intro,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/terms$/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
});

test("[PGS-022] the rendered /privacy equals GET /api/pages/privacy (a hidden Terms answers 404 on both)", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await savePage(fx!.api, "terms", (pg) => ({ ...contentFields(pg), visible: false }));
  await open(page, "/privacy");
  const api = (await (await page.request.get(`${prodOrigin}/api/pages/privacy`)).json()) as {
    title: string;
    intro: string;
    body: unknown;
    contentUpdatedAt: string;
  };
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(api.title);
  await expect(slot(page, "page-intro")).toHaveText(api.intro);
  const label = new Date(api.contentUpdatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  await expect(slot(page, "page-last-updated")).toHaveText(`Last updated · ${label}`);
  expect(await blockLines(page).allTextContents()).toEqual(blockTexts(api.body));
  expect((await page.request.get(`${prodOrigin}/api/pages/terms`)).status()).toBe(404);
  expect((await page.goto("/terms"))!.status()).toBe(404);
});

test("[PGS-092] h3, ordered lists, links, inline code and a long URL follow the page variant and wrap inside the 390 column", async ({
  page,
}, info) => {
  only(info, 390);
  await fresh();
  changes();
  const longUrl = `https://example.com/${"averylongpathsegment".repeat(8)}`;
  const t = (text: string, marks?: unknown[]) => ({
    type: "text",
    text,
    ...(marks ? { marks } : {}),
  });
  await savePage(fx!.api, "privacy", (pg) => ({
    ...contentFields(pg),
    intro: "",
    body: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 3 }, content: [t("A smaller heading")] },
        {
          type: "orderedList",
          content: ["One", "Two"].map((x) => ({
            type: "listItem",
            content: [{ type: "paragraph", content: [t(x)] }],
          })),
        },
        {
          type: "paragraph",
          content: [
            t("Read "),
            t("the guide", [{ type: "link", attrs: { href: "https://example.com/guide" } }]),
            t(" and run "),
            t("pnpm verify", [{ type: "code" }]),
            t("."),
          ],
        },
        { type: "paragraph", content: [t(longUrl)] },
      ],
    },
  }));
  await serveE2eMedia(page);
  await eventually(page, "/privacy", async () => {
    await expect(slot(page, "page-rich-text").locator("h3")).toHaveText("A smaller heading");
  });
  // A legal page without intro leaves the intro row out.
  await expect(slot(page, "page-intro")).toHaveCount(0);
  const rich = slot(page, "page-rich-text").locator('[data-slot="rich-text"]');
  await expectMatchesFigma(
    rich.locator("h3"),
    { color: "foreground", font: "heading-h4", lineHeight: 19 },
    light,
  );
  await expectMatchesFigma(
    rich.locator("ol"),
    { color: "foreground-secondary", font: "body-default", padding: [0, 0, 0, 22.5] },
    light,
  );
  expect(await rich.locator("ol").evaluate((el) => getComputedStyle(el).listStyleType)).toBe(
    "decimal",
  );
  const link = rich.locator("a");
  await expectMatchesFigma(link, { color: "foreground" }, light);
  expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine)).toContain(
    "underline",
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expectMatchesFigma(
    rich.locator("code"),
    { background: "muted", color: "foreground", font: "mono-small", lineHeight: 16, radius: 6 },
    light,
  );
  // overflow-wrap anywhere wins over the shared break-words (Task 1 note), so the URL breaks inside the column.
  expect(await rich.evaluate((el) => getComputedStyle(el).overflowWrap)).toBe("anywhere");
  const fit = await rich.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(fit.scroll).toBeLessThanOrEqual(fit.client);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

async function expectAxeClean(page: Page, what: string) {
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${what} ${mode}`).toEqual([]);
  }
}

test("[PGS-110] axe is clean on /about, /privacy, /terms, the 404 and / (footer) in Light and Dark, with one h1 and the landmarks", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "axe at 1440 and 390");
  await fresh();
  for (const path of ["/about", "/privacy", "/terms", "/nope-axe", "/"]) {
    await open(page, path);
    // The navbar row is the one banner (the fixture has a published profile; without one the pages render no navbar).
    await expect(page.getByRole("banner"), path).toHaveCount(1);
    await expect(page.getByRole("main"), path).toHaveCount(1);
    await expect(page.getByRole("contentinfo"), path).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Footer" }), path).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Legal" }), path).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
    await expectAxeClean(page, path);
  }
});

test("[PGS-110] a Bengali title and body render unclipped on a legal page", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "at 1440 and 390");
  await fresh();
  changes();
  const title = "গোপনীয়তা নীতি ও তথ্য সুরক্ষা";
  const paragraph = "এই সাইট আপনার তথ্য কীভাবে ব্যবহার করে তা এখানে লেখা আছে। কিছুই বিক্রি করা হয় না।";
  await savePage(fx!.api, "privacy", (pg) => ({
    ...contentFields(pg),
    title,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: paragraph }] }],
    },
  }));
  await serveE2eMedia(page);
  await eventually(page, "/privacy", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });
  for (const el of [page.getByRole("heading", { level: 1 }), blocks(page).first()] as Locator[]) {
    const m = await el.evaluate((node) => ({
      scrollW: node.scrollWidth,
      clientW: node.clientWidth,
      scrollH: node.scrollHeight,
      clientH: node.clientHeight,
    }));
    expect(m.scrollW, "no horizontal clip").toBeLessThanOrEqual(m.clientW);
    expect(m.scrollH, "no vertical clip").toBeLessThanOrEqual(m.clientH + 1);
  }
  await expectAxeClean(page, "/privacy (Bengali)");
});

// prosemirror-view writes this class name on a focused editor; Tiptap and ProseMirror code carries it (RTE-010).
const EDITOR_MARKER = "ProseMirror-focused";
const CHUNK = /\/_next\/static\/chunks\/[^"'\\\s)]+\.js/g;
function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith(".js")) yield path;
  }
}

test("[PGS-113] /about, /privacy and /terms ship no editor code and stay under 100 KB of gzipped HTML", async ({
  request,
}, info) => {
  only(info, 1440);
  await fresh();
  // Control: the build has the editor chunk, so the check below can fail.
  expect(
    [...walk(".next/static/chunks")].some((f) => readFileSync(f, "utf8").includes(EDITOR_MARKER)),
  ).toBe(true);
  for (const path of ["/about", "/privacy", "/terms"]) {
    const res = await request.get(`${prodOrigin}${path}`);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(gzipSync(html).length, `${path} gzipped HTML`).toBeLessThan(100 * 1024);
    const chunks = [...new Set(html.match(CHUNK) ?? [])];
    expect(chunks.length, path).toBeGreaterThan(0);
    for (const chunk of chunks) {
      const body = await (await request.get(`${prodOrigin}${chunk}`)).text();
      expect(body.includes(EDITOR_MARKER), `${path} ${chunk}`).toBe(false);
      expect(/@tiptap|prosemirror-(view|state|model)/.test(body), `${path} ${chunk}`).toBe(false);
    }
  }
});
