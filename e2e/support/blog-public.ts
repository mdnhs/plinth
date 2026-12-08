import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import {
  homeSectionFigma,
  listFigma,
  postFigma,
  rowFigma,
  type Width,
} from "../../src/features/blog/components/public/blog-public.figma";
import { expectMatchesFigma } from "./figma-expect";
import { prodOrigin } from "./servers";
import type { E2eTheme } from "./theme";

/* Shared steps of the public Blog e2e specs (Blog plan Task 6). */

export const WIDTHS = {
  "desktop-1920": 1920,
  "desktop-1440": 1440,
  "tablet-768": 768,
  "mobile-390": 390,
} as const;
export const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
export const slot = (page: Page | Locator, name: string) => page.locator(`[data-slot="${name}"]`);
export const light: E2eTheme = { mode: "light", accent: "green" };
export const dark: E2eTheme = { mode: "dark", accent: "green" };
export const violet: E2eTheme = { mode: "light", accent: "violet" };

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
}

export async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#blog")).toBeVisible();
  await settle(page);
}

export async function openList(page: Page, query = "") {
  await page.goto(`${prodOrigin}/blog${query}`);
  await expect(page.locator('[data-slot="blog-page-title"]')).toBeVisible();
  await settle(page);
}

export async function openPost(page: Page, slug: string) {
  await page.goto(`${prodOrigin}/blog/${slug}`);
  await expect(page.locator('[data-slot="post-title"]')).toBeVisible();
  await settle(page);
}

async function strictRow(row: Locator, w: Width, theme: E2eTheme) {
  const r = rowFigma(w);
  await expectMatchesFigma(row, r.row, theme);
  await expectMatchesFigma(row.locator("p").first(), r.meta, theme);
  await expectMatchesFigma(row.locator("h2, h3").first(), r.title, theme);
  await expectMatchesFigma(row.locator("p").nth(1), r.excerpt, theme);
}

/** The strict layer of the home Blog section rows (BLG-061, BLG-087). */
export async function strictHome(page: Page, w: Width, theme: E2eTheme) {
  const f = homeSectionFigma(w);
  await expectMatchesFigma(slot(page, "blog-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "blog-header-inner"), f.headerInner, theme);
  const header = page.locator('#blog [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "blog-content-inner"), f.contentInner, theme);
  await strictRow(page.locator('#blog a[href^="/blog/"]').first(), w, theme);
}

/** The strict layer of `/blog` (BLG-064, BLG-065, BLG-087). */
export async function strictList(page: Page, w: Width, theme: E2eTheme) {
  const f = listFigma(w);
  await expectMatchesFigma(slot(page, "blog-page-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "blog-page-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "blog-page-intro"), f.intro, theme);
  await expectMatchesFigma(slot(page, "blog-filter"), f.chips, theme);
  const chips = slot(page, "blog-filter-chip");
  await expectMatchesFigma(chips.first(), f.chipActive, theme);
  await expectMatchesFigma(chips.nth(1), f.chip, theme);
  await expectMatchesFigma(slot(page, "blog-list-inner"), f.listInner, theme);
  await expectMatchesFigma(slot(page, "blog-pagination"), f.pagination, theme);
  await expectMatchesFigma(slot(page, "blog-page-newer"), f.newer, theme);
  await expectMatchesFigma(slot(page, "blog-page-older"), f.older, theme);
  await expectMatchesFigma(slot(page, "blog-page-label"), f.pageLabel, theme);
  await strictRow(slot(page, "blog-list-rows").locator("a").first(), w, theme);
}

/** The strict layer of a post page with the drawn article (BLG-068..BLG-070, BLG-087). */
export async function strictPost(page: Page, w: Width, theme: E2eTheme) {
  const f = postFigma(w);
  await expectMatchesFigma(slot(page, "post-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "post-back"), f.back, theme);
  await expectMatchesFigma(slot(page, "post-meta"), f.meta, theme);
  await expectMatchesFigma(slot(page, "post-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "post-lead"), f.lead, theme);
  await expectMatchesFigma(slot(page, "post-author"), f.author, theme);
  await expectMatchesFigma(slot(page, "post-author").locator("p"), f.authorName, theme);
  await expectMatchesFigma(slot(page, "post-cover"), f.cover, theme);
  await expectMatchesFigma(slot(page, "post-body-inner"), f.bodyInner, theme);
  await expectMatchesFigma(slot(page, "post-article"), f.article, theme);
  await expectMatchesFigma(slot(page, "share-row"), f.share, theme);
  await expectMatchesFigma(slot(page, "share-copy"), f.copy, theme);
  await expectMatchesFigma(slot(page, "share-linkedin"), f.linkedIn, theme);
  await expectMatchesFigma(slot(page, "more-posts-inner"), f.moreInner, theme);
  await strictRow(slot(page, "more-posts-rows").locator("a").first(), w, theme);
}

/** Rendered rows of a list as the reader sees them (title, link, meta, excerpt). */
export async function renderedRows(list: Locator) {
  return list.locator("a").evaluateAll((links) =>
    links.map((a) => {
      const ps = a.querySelectorAll("p");
      return {
        href: a.getAttribute("href"),
        meta: ps[0]?.textContent ?? "",
        title: a.querySelector("h2, h3")?.textContent ?? "",
        excerpt: ps[1]?.textContent ?? "",
      };
    }),
  );
}

/**
 * The page's own client chunks (outside the shared site layout's) from the build's client reference manifest, with
 * their gzip sizes (BLG-088). Reads the production build of this tree's `.next`.
 */
export function pageOnlyChunks(manifestPath: string, pageEntry: string) {
  // The manifest is a script that assigns into `globalThis.__RSC_MANIFEST`: run it in its own empty context.
  const sandbox: { __RSC_MANIFEST?: Record<string, unknown> } = {};
  runInNewContext(readFileSync(manifestPath, "utf8"), sandbox);
  const manifest = Object.values(sandbox.__RSC_MANIFEST ?? {})[0] as {
    entryJSFiles: Record<string, string[]>;
  };
  const files = manifest.entryJSFiles;
  const layout = new Set(files["[project]/src/app/(site)/layout"] ?? []);
  const page = files[pageEntry] ?? [];
  return page
    .filter((chunk) => !layout.has(chunk))
    .map((chunk) => {
      const body = readFileSync(`.next/${chunk}`);
      return { chunk, gzip: gzipSync(body).length, text: body.toString("utf8") };
    });
}
