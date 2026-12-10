import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  blogContentRowFigma as cf,
  mobileBlogEditorFigma as ef,
  mobileBlogListFigma as lf,
  mobileBlogSettingsSheetFigma as sf,
  mobileBlogSlashSheetFigma as slf,
} from "../../src/features/blog/components/admin/mobile-blog.figma";
import { actionsSheetFigma as asf } from "../../src/features/experience/components/admin/mobile-experience.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { blogPost, blogPostSlugRedirect, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { bottomSheetFigma } from "../../src/shared/ui/bottom-sheet/bottom-sheet.figma";
import { statusBadgeFigma } from "../../src/shared/ui/status-badge/status-badge.figma";
import { DRAFT_TITLE, resetAdminBlog, type AdminBlogFixture } from "../fixtures/blog/admin";
import { serveMedia, setStorage, signIn } from "../support/blog-admin";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin Blog at 390x844 with touch (BLG-050..BLG-054, BLG-085 mobile), production server on the Neon test branch, the
// admin-drawn fixture of the desktop specs. Figma: only the Content row 108:4970 is drawn; the list, the sheet and the
// editor are undrawn (OD-198) and strict against the nearest looks (109:5128, 108:5278, 109:4940, OD-172, 107:4960).
// The on-screen keyboard is emulated with a fake `window.visualViewport` (as EDU-051): what a real iOS or Android
// keyboard does to the page cannot be checked in headless Chromium.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
let fixture: AdminBlogFixture;

const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes = [light, dark];

const PINNED = "Building a design system with shadcn/ui and Tailwind";
const SECOND = "Automating frontend work with Claude Code and MCP";

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "mobile-390") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  await seed(db);
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  owner = await createTestOwner(auth);
});

test.afterAll(async () => {
  if (db) {
    await db.delete(blogPostSlugRedirect).catch(() => {});
    await db.delete(blogPost).catch(() => {});
    await setStorage(db, "none").catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  onlyMobile(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  fixture = await resetAdminBlog(db!);
  await setStorage(db!, "configured");
});

/**
 * A 390x844 touch context, signed in. `keyboard`: a controllable stand-in for `window.visualViewport`
 * (`window.__vv`), so an overlaying on-screen keyboard can be emulated (iOS Safari, Chrome Android's default).
 */
async function openMobile(browser: Browser, path: string, options: { keyboard?: boolean } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  if (options.keyboard) {
    await context.addInitScript(() => {
      const vv = Object.assign(new EventTarget(), {
        width: 390,
        height: 844,
        offsetTop: 0,
        offsetLeft: 0,
        pageTop: 0,
        pageLeft: 0,
        scale: 1,
        onresize: null,
        onscroll: null,
      });
      Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
      (window as unknown as { __vv: typeof vv }).__vv = vv;
    });
  }
  await signIn(context, owner!);
  const page = await context.newPage();
  await serveMedia(page);
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

/** Opens the on-screen keyboard of the fake visual viewport: the visible band becomes [0, height). */
const setKeyboard = (page: Page, height: number) =>
  page.evaluate((h) => {
    const vv = (window as unknown as { __vv: EventTarget & Record<string, number> }).__vv;
    vv.height = h;
    vv.dispatchEvent(new Event("resize"));
  }, height);

const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const appBar = (page: Page) => page.locator('[data-slot="mobile-app-bar"]');
const card = (page: Page, title: string) =>
  page.locator('[data-slot="blog-mobile-card"]').filter({
    has: page.locator('[data-slot="blog-mobile-card-title"]', { hasText: exactly(title) }),
  });
const filter = (page: Page) => page.getByRole("radiogroup", { name: "Filter posts" });
const actionsSheet = (page: Page) => page.getByTestId("blog-actions-sheet");
const title = (page: Page) => page.getByRole("textbox", { name: "Post title" });
const body = (page: Page) => page.getByRole("textbox", { name: "Post body" });
const dock = (page: Page) => page.getByTestId("blog-mobile-action-bar");
const statusText = (page: Page) => dock(page).locator('[data-slot="blog-save-status-text"]');
const publish = (page: Page) => dock(page).getByRole("button", { name: /^Publish/ });
const settingsSheet = (page: Page) => page.locator('[data-slot="blog-settings-sheet"]');
const floating = (page: Page) => page.getByRole("toolbar", { name: "Formatting" });

async function readyList(page: Page) {
  await expect(filter(page)).toBeVisible();
  await expect(appBar(page)).toBeVisible();
}

async function readyEditor(page: Page) {
  await expect(title(page)).toBeVisible();
  await expect(body(page)).toBeVisible();
  await expect(dock(page)).toBeVisible();
}

/**
 * Puts the caret at the end of a body paragraph (End moves to the end of the wrapped visual line at 390, not of the
 * paragraph).
 */
async function caretAtEnd(page: Page, paragraph: Locator) {
  await paragraph.click();
  await paragraph.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
}

async function rowOf(id: string) {
  const [row] = await db!.select().from(blogPost).where(eq(blogPost.id, id));
  return row!;
}

/** A touch target of at least 44x44: the edges of the 44px square around its centre hit the control. */
async function expectTarget44(locator: Locator, name: string) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const hits = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [
      [-21.5, 0],
      [21.5, 0],
      [0, -21.5],
      [0, 21.5],
    ].map(([dx, dy]) => {
      const hit = document.elementFromPoint(cx + dx!, cy + dy!);
      return hit === el || el.contains(hit);
    });
  });
  expect(hits, `${name} is at least 44x44`).toEqual([true, true, true, true]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const scroller = document.querySelector("main")?.parentElement;
    const sheet = document.querySelector('[data-slot="blog-settings-sheet-body"]');
    return {
      doc: doc.scrollWidth - doc.clientWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
      sheet: sheet ? sheet.scrollWidth - sheet.clientWidth : 0,
    };
  });
  expect(overflow).toEqual({ doc: 0, main: 0, sheet: 0 });
}

async function axeClean(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations, label).toEqual([]);
}

/** The draft made publishable: an excerpt, through the database. */
async function giveDraftExcerpt(id: string, excerpt = "A short excerpt.") {
  const row = await rowOf(id);
  await db!
    .update(blogPost)
    .set({ draft: { ...row.draft!, excerpt } })
    .where(eq(blogPost.id, id));
}

// ----- The list (BLG-050, BLG-051) -----

test("[BLG-050] the app bar is 'Blog' with Back to Content, search and +; the filter and no desktop header", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  await expect(appBar(page).locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Blog");
  await expect(appBar(page).getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/content",
  );
  await expect(appBar(page).getByRole("link", { name: "Write a post" })).toHaveAttribute(
    "href",
    "/admin/blog/new",
  );
  await expect(appBar(page).getByRole("button", { name: "Search posts" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  // The h1 is for assistive technology; the desktop header, tabs and search are not shown.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Blog");
  await expect(page.locator('[data-slot="blog-write"]')).toBeHidden();
  await expect(page.getByRole("tablist")).toBeHidden();
  await expect(filter(page).getByRole("radio")).toHaveText([
    "All · 6",
    "Published · 5",
    "Scheduled · 0",
    "Drafts · 1",
  ]);
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(6);
  await expect(page.locator('[data-slot="blog-mobile-card"]').first()).toContainText(PINNED);
  await expect(page.locator('[data-slot="blog-mobile-card"]').last()).toContainText(DRAFT_TITLE);
  await context.close();
});

test("[BLG-050] the filter, the cards and the app bar actions in their nearest looks (strict Light/Dark, OD-198)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  const pinned = card(page, PINNED);
  const draft = card(page, DRAFT_TITLE);
  await expect(pinned.locator('[data-slot="blog-mobile-card-meta"]')).toHaveText(
    "Nov 12, 2026 · 6 min read",
  );
  await expect(draft.locator('[data-slot="blog-mobile-card-meta"]')).toHaveText(
    "Edited 3 hours ago · 2 min read",
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyList(page);
    await expectMatchesFigma(filter(page), lf.filter, theme);
    await expectMatchesFigma(filter(page).getByRole("radio").first(), lf.segment, theme);
    await expectMatchesFigma(pinned, lf.card, theme);
    await expectMatchesFigma(draft, lf.card, theme);
    await expectMatchesFigma(
      pinned.locator('[data-slot="blog-mobile-card-stack"]'),
      lf.stack,
      theme,
    );
    await expectMatchesFigma(
      pinned.locator('[data-slot="blog-mobile-card-title"]'),
      lf.title,
      theme,
    );
    await expectMatchesFigma(pinned.locator('[data-slot="blog-mobile-card-meta"]'), lf.meta, theme);
    await expectMatchesFigma(
      pinned.locator('[data-slot="blog-mobile-card-pinned"]'),
      lf.pinned,
      theme,
    );
    await expectMatchesFigma(
      pinned.locator('[data-slot="status-badge"]'),
      statusBadgeFigma.published,
      theme,
    );
    await expectMatchesFigma(
      draft.locator('[data-slot="status-badge"]'),
      { ...statusBadgeFigma.draft, width: undefined },
      theme,
    );
    await expectMatchesFigma(pinned.locator('[data-slot="blog-mobile-card-more"]'), lf.more, theme);
    await expectMatchesFigma(
      appBar(page).locator('[data-slot="mobile-app-bar-secondary"]'),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(
      appBar(page).locator('[data-slot="mobile-app-bar-trailing"]'),
      lf.appBarAction,
      theme,
    );
  }
  // The title stays centred between Back plus its spacer and search plus +.
  const titleBox = (await appBar(page)
    .locator('[data-slot="mobile-app-bar-title"]')
    .boundingBox())!;
  expect(Math.abs(titleBox.x + titleBox.width / 2 - 195)).toBeLessThanOrEqual(1);
  await context.close();
});

test("[BLG-050] the filter fits 358 or scrolls sideways and reads its tab into the URL; Drafts shows the draft only", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  const scroller = page.locator('[data-slot="blog-mobile-filter"]');
  const widths = await scroller.evaluate((el) => ({
    scroll: el.scrollWidth,
    client: el.clientWidth,
    group: el.querySelector('[role="radiogroup"]')!.getBoundingClientRect().width,
    // No segment label is cut.
    cut: [...el.querySelectorAll<HTMLElement>('[role="radio"]')].filter(
      (r) => r.scrollWidth > r.clientWidth,
    ).length,
  }));
  expect(widths.client).toBe(358);
  // The four segments fill 358 when they fit, else the filter scrolls sideways (never the page).
  expect(widths.group).toBeGreaterThanOrEqual(358);
  expect(widths.scroll).toBe(Math.max(358, Math.ceil(widths.group)));
  expect(widths.cut).toBe(0);
  await expectNoHorizontalOverflow(page);
  await filter(page).getByRole("radio", { name: "Drafts · 1" }).click();
  await expect(page).toHaveURL(/\?tab=drafts$/);
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(1);
  await expect(card(page, DRAFT_TITLE)).toBeVisible();
  // The chosen segment is scrolled into view.
  const segment = (await filter(page).getByRole("radio", { name: "Drafts · 1" }).boundingBox())!;
  expect(segment.x + segment.width).toBeLessThanOrEqual(390 - 16 + 1);
  await filter(page).getByRole("radio", { name: "Scheduled · 0" }).click();
  await expect(page.getByText("No scheduled posts")).toBeVisible();
  await context.close();
});

test("[BLG-050] the app bar search icon opens the search; typing filters and lands in ?q=", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  const icon = appBar(page).getByRole("button", { name: "Search posts" });
  await expect(icon).toHaveAttribute("aria-expanded", "false");
  await icon.click();
  await expect(icon).toHaveAttribute("aria-expanded", "true");
  const field = page.getByRole("searchbox", { name: "Search posts" });
  await expect(field).toBeFocused();
  await field.fill("redux");
  await expect(page).toHaveURL(/\?q=redux$/);
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(1);
  await expect(card(page, DRAFT_TITLE)).toBeVisible();
  // A reload keeps the search open with its text.
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search posts" })).toHaveValue("redux");
  // The icon again closes the row and clears the search.
  await appBar(page).getByRole("button", { name: "Search posts" }).click();
  await expect(page.getByRole("searchbox", { name: "Search posts" })).toHaveCount(0);
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(6);
  await context.close();
});

test("[BLG-050] Load more appends the older posts", async ({ browser }) => {
  await resetAdminBlog(db!, { extraPublished: 16 });
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(20);
  const more = page.getByRole("button", { name: "+ 2 older posts · Load more" });
  await more.click();
  await expect(page.locator('[data-slot="blog-mobile-card"]')).toHaveCount(22);
  await expect(more).toHaveCount(0);
  await context.close();
});

test("[BLG-050] list targets are at least 44px and nothing scrolls sideways", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  await expectNoHorizontalOverflow(page);
  await expectTarget44(appBar(page).getByRole("link", { name: "Back" }), "Back");
  await expectTarget44(appBar(page).getByRole("button", { name: "Search posts" }), "Search");
  await expectTarget44(appBar(page).getByRole("link", { name: "Write a post" }), "Write a post");
  await expectTarget44(filter(page).getByRole("radio", { name: "All · 6" }), "All");
  await expectTarget44(filter(page).getByRole("radio", { name: "Published · 5" }), "Published");
  await expectTarget44(
    card(page, SECOND).getByRole("button", { name: `More actions for ${SECOND}` }),
    "⋯",
  );
  await expectTarget44(card(page, SECOND).getByRole("link", { name: SECOND }), "card");
  await card(page, SECOND).getByRole("link", { name: SECOND }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/blog/${fixture.ids.get(SECOND)}$`));
  await context.close();
});

test("[BLG-051] ⋯ opens the actions sheet (the 108:5278 look, strict Light/Dark): title, Status · date and the rows", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  const more = card(page, PINNED).getByRole("button", { name: `More actions for ${PINNED}` });
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyList(page);
    await more.click();
    const sheet = actionsSheet(page);
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: PINNED })).toBeVisible();
    await expect(sheet).toContainText("Published · Nov 12, 2026");
    await expect(
      sheet.locator('[data-slot="menu-item"], a, button').filter({ visible: true }),
    ).toHaveText(
      ["Edit", "View on site", "Copy link", "Duplicate", "Move to drafts", "Delete"].map((t) =>
        exactly(t),
      ),
    );
    await expectMatchesFigma(sheet, { ...asf.content, height: undefined }, theme);
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-grabber"]'),
      asf.grabber,
      theme,
    );
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-handle"]'),
      asf.handle,
      theme,
    );
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-header"]'),
      // A long title wraps (the drawn header is 45 high for a one-line title).
      { ...asf.header, height: undefined },
      theme,
    );
    await expectMatchesFigma(sheet.getByRole("link", { name: "Edit" }), asf.item, theme);
    await expectMatchesFigma(sheet.getByRole("button", { name: "Delete" }), asf.destructive, theme);
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-separator"]'),
      asf.separator,
      theme,
    );
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    // Focus returns to the ⋯ that opened it.
    await expect(more).toBeFocused();
  }
  await context.close();
});

test("[BLG-051] Move to drafts and Delete from the sheet: toasts, the badge and the confirm", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog");
  await readyList(page);
  await card(page, SECOND)
    .getByRole("button", { name: `More actions for ${SECOND}` })
    .click();
  await actionsSheet(page).getByRole("button", { name: "Move to drafts" }).click();
  await expect(page.getByText("Moved to drafts")).toBeVisible();
  await expect(card(page, SECOND).locator('[data-slot="status-badge"]')).toHaveText("Draft");
  await expect(filter(page).getByRole("radio", { name: "Drafts · 2" })).toBeVisible();
  await card(page, SECOND)
    .getByRole("button", { name: `More actions for ${SECOND}` })
    .click();
  await actionsSheet(page).getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this post?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Post deleted")).toBeVisible();
  await expect(card(page, SECOND)).toHaveCount(0);
  await context.close();
});

// ----- The editor (BLG-052, BLG-053) -----

test("[BLG-052] the editor: app bar 'Edit post' with Back and the eye, the full-width canvas, Post settings and the action bar (strict Light/Dark)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await expect(appBar(page).locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Edit post");
  await expect(appBar(page).getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/blog",
  );
  await expect(appBar(page).getByRole("button", { name: "Preview" })).toBeEnabled();
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toHaveCount(0);
  await expect(page.locator('[data-slot="blog-editor-bar"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="blog-settings"]')).toHaveCount(0);
  await expect(statusText(page)).toHaveText(/^Draft saved · .* · \d+ words$/);
  await expect(dock(page).getByRole("button", { name: "Schedule" })).toBeVisible();
  await expect(publish(page)).toHaveText("Publish");
  // No excerpt: Publish is drawn at 50% and stays pressable (BLG-042).
  await expect(publish(page)).toHaveAttribute("aria-disabled", "true");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(page.locator('[data-slot="blog-writing-canvas"]'), ef.canvas, theme);
    await expectMatchesFigma(title(page), ef.title, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="blog-mobile-settings-button"]'),
      ef.settingsButton,
      theme,
    );
    await expectMatchesFigma(
      dock(page).locator('[data-slot="mobile-action-bar"]'),
      ef.actionBar,
      theme,
    );
    await expectMatchesFigma(publish(page), ef.publish, theme);
    await expectMatchesFigma(
      dock(page).locator('[data-slot="mobile-action-bar-link"]'),
      ef.scheduleLink,
      theme,
    );
  }
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[BLG-052] editor targets are at least 44px; the end of the body is not under the action bar", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await expectTarget44(appBar(page).getByRole("link", { name: "Back" }), "Back");
  await expectTarget44(appBar(page).getByRole("button", { name: "Preview" }), "Preview");
  await expectTarget44(page.getByRole("button", { name: "Post settings" }), "Post settings");
  await expectTarget44(dock(page).getByRole("button", { name: "Schedule" }), "Schedule");
  await expectTarget44(publish(page), "Publish");
  // Scrolled to the end, Post settings sits above the docked bar.
  await page.getByRole("button", { name: "Post settings" }).evaluate((el) => {
    const scroller = document.querySelector("main")!.parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
    return el;
  });
  const button = (await page.getByRole("button", { name: "Post settings" }).boundingBox())!;
  const barBox = (await dock(page).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(barBox.y);
  await context.close();
});

test("[BLG-052] Post settings opens the settings as a full-height bottom sheet (OD-172 look, strict Light/Dark); its edits save", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await page.getByRole("button", { name: "Post settings" }).click();
    const sheet = settingsSheet(page);
    await expect(sheet).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Post settings" })).toBeVisible();
    await expectMatchesFigma(sheet, sf.content, theme);
    await expectMatchesFigma(
      sheet.locator('[data-slot="blog-settings-sheet-header"]'),
      sf.header,
      theme,
    );
    await expectMatchesFigma(
      sheet.locator('[data-slot="blog-settings-sheet-title"]'),
      sf.title,
      theme,
    );
    await expectMatchesFigma(
      sheet.locator('[data-slot="blog-settings-sheet-close"]'),
      sf.close,
      theme,
    );
    await expectMatchesFigma(
      sheet.locator('[data-slot="blog-settings-sheet-body"]'),
      sf.body,
      theme,
    );
    await expectMatchesFigma(sheet.locator('[data-slot="blog-settings"]'), sf.fields, theme);
    await expectNoHorizontalOverflow(page);
    await expectTarget44(sheet.getByRole("button", { name: "Close" }), "Close");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
  }
  await page.getByRole("button", { name: "Post settings" }).click();
  const excerpt = settingsSheet(page).getByRole("textbox", { name: /Excerpt/ });
  await excerpt.fill("Small stores, two things in Redux.");
  await page.keyboard.press("Escape");
  await expect(settingsSheet(page)).toBeHidden();
  // The sheet opens from state: focus goes back to Post settings.
  await expect(page.getByRole("button", { name: "Post settings" })).toBeFocused();
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  await expect
    .poll(async () => (await rowOf(fixture.draftId)).draft?.excerpt)
    .toBe("Small stores, two things in Redux.");
  // Publish is no longer blocked.
  await expect(publish(page)).not.toHaveAttribute("aria-disabled", "true");
  await context.close();
});

test("[BLG-052] a blocked Publish opens the settings sheet on Excerpt and names what to fix", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await publish(page).click({ force: true });
  await expect(page.getByText("Fix 1 thing before publishing")).toBeVisible();
  await expect(settingsSheet(page)).toBeVisible();
  await expect(settingsSheet(page).getByRole("textbox", { name: /Excerpt/ })).toBeFocused();
  await context.close();
});

test("[BLG-052] the eye saves first and opens the preview in a new tab", async ({ browser }) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await title(page).fill("Previewed on a phone");
  const popup = context.waitForEvent("page");
  await appBar(page).getByRole("button", { name: "Preview" }).click();
  const preview = await popup;
  await preview.waitForURL(new RegExp(`/admin/blog/${fixture.draftId}/preview$`));
  await expect(preview.getByText("Previewed on a phone").first()).toBeVisible();
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("Previewed on a phone");
  await context.close();
});

test("[BLG-052] Schedule from the action bar: the bottom sheet, the toast, Scheduled and Unschedule", async ({
  browser,
}) => {
  await giveDraftExcerpt(fixture.draftId);
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await dock(page).getByRole("button", { name: "Schedule" }).click();
  const sheet = page.getByRole("dialog", { name: "Schedule post" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Times are in UTC");
  await expectTarget44(sheet.getByRole("button", { name: "Schedule post" }), "Schedule post");
  await sheet.getByLabel("Date").fill("2020-01-01");
  await sheet.getByRole("button", { name: "Schedule post" }).click();
  await expect(sheet.locator('[data-slot="blog-schedule-error"]')).toBeVisible();
  const next = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await sheet.getByLabel("Date").fill(next);
  await sheet.getByLabel("Time").selectOption("09:00");
  await sheet.getByRole("button", { name: "Schedule post" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText(/^Post scheduled for /)).toBeVisible();
  await expect(dock(page).getByRole("button", { name: "Unschedule" })).toBeVisible();
  // Focus returns to the bar's link (now Unschedule) once the request is done.
  await expect(dock(page).getByRole("button", { name: "Unschedule" })).toBeFocused();
  const row = await rowOf(fixture.draftId);
  expect(row.status).toBe("scheduled");
  expect(row.scheduledAt?.toISOString()).toBe(`${next}T09:00:00.000Z`);
  await dock(page).getByRole("button", { name: "Unschedule" }).click();
  await expect(page.getByText("Post unscheduled")).toBeVisible();
  await expect(dock(page).getByRole("button", { name: "Schedule" })).toBeVisible();
  await context.close();
});

test("[BLG-052] the floating toolbar stays above the on-screen keyboard (fake visual viewport)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`, {
    keyboard: true,
  });
  await readyEditor(page);
  // A paragraph low on the screen: the keyboard (a 420px visible band) would cover it.
  const last = body(page).locator("p").last();
  await last.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await last.click({ position: { x: 4, y: 10 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(floating(page)).toBeVisible();
  await setKeyboard(page, 420);
  await expect
    .poll(async () => {
      const box = (await floating(page).boundingBox())!;
      const caret = await page.evaluate(
        () => window.getSelection()!.getRangeAt(0).getBoundingClientRect().bottom,
      );
      return box.y >= 0 && box.y + box.height <= 420 && caret <= 420;
    })
    .toBe(true);
  // The keyboard closes: the toolbar is still over the selection.
  await setKeyboard(page, 844);
  await expect(floating(page)).toBeVisible();
  await context.close();
});

test('[BLG-052] the "/" menu opens as a bottom sheet; a choice turns the line into that block', async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await caretAtEnd(page, body(page).locator("p").first());
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  const sheet = page.getByRole("dialog", { name: "Insert block" });
  await expect(sheet).toBeVisible();
  const menu = sheet.getByRole("menu", { name: "Insert block" });
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Heading",
    "Subheading",
    "Bullet list",
    "Numbered list",
    "Quote",
    "Code block",
    "Image",
  ]);
  for (const theme of themes) {
    await expectMatchesFigma(
      page.locator('[data-slot="rich-text-slash-sheet"]'),
      slf.content,
      theme,
    );
    // The second row: the first holds focus (its ring takes a 1px margin).
    await expectMatchesFigma(menu.getByRole("menuitem").nth(1), bottomSheetFigma.item, theme);
    if (theme === light) await page.evaluate(() => document.documentElement.classList.add("dark"));
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await expectTarget44(menu.getByRole("menuitem", { name: "Heading", exact: true }), "Heading");
  await menu.getByRole("menuitem", { name: "Heading", exact: true }).click();
  // No wait: the caret is handed back inside the tap, so typing right away is kept.
  await page.keyboard.type("A new section");
  await expect(sheet).toBeHidden();
  await expect(body(page).locator("h2", { hasText: "A new section" })).toHaveCount(1);
  await context.close();
});

test("[BLG-053] the focused field scrolls into view above the on-screen keyboard (fake visual viewport)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`, {
    keyboard: true,
  });
  await readyEditor(page);
  const last = body(page).locator("p").last();
  await last.evaluate((el) => el.scrollIntoView({ block: "end" }));
  await last.click({ position: { x: 4, y: 10 } });
  await page.keyboard.press("End");
  // An overlaying keyboard: only the top 400px stay visible; the caret is brought above it.
  await setKeyboard(page, 400);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
        return r.top >= 0 && r.bottom <= 400;
      }),
    )
    .toBe(true);
  // The title too, scrolled out of view first.
  await setKeyboard(page, 844);
  await title(page).focus();
  await page.evaluate(() => {
    const scroller = document.querySelector("main")!.parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await setKeyboard(page, 400);
  await expect
    .poll(async () => {
      const box = (await title(page).boundingBox())!;
      return box.y >= 0 && box.y + Math.min(box.height, 60) <= 400;
    })
    .toBe(true);
  await context.close();
});

test("[BLG-053] autosave on mobile: the action bar's status line, and the leave dialog on Back while a save is pending", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await title(page).fill("Written on a phone");
  await expect(statusText(page)).toHaveText("Unsaved changes");
  await appBar(page).getByRole("link", { name: "Back" }).click();
  const leave = page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
  await expect(leave).toBeVisible();
  await leave.getByRole("button", { name: "Keep editing" }).click();
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("Written on a phone");
  await appBar(page).getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/admin\/blog$/);
  await context.close();
});

test("[BLG-053] a change from a second tab on mobile: 409 stops autosave, keeps the text, disables Publish and Schedule", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  const read = await context.request.get(`${prodOrigin}/api/admin/blog/${fixture.draftId}`);
  const { post } = (await read.json()) as {
    post: { version: number; editing: Record<string, unknown> };
  };
  const other = await context.request.put(`${prodOrigin}/api/admin/blog/${fixture.draftId}/draft`, {
    headers: { origin: prodOrigin },
    data: { version: post.version, post: { ...post.editing, title: "From the second tab" } },
  });
  expect(other.status()).toBe(200);
  await title(page).fill("Typed on the phone");
  const alert = page.locator('[data-slot="blog-conflict"]');
  await expect(alert).toBeVisible({ timeout: 15_000 });
  // A background autosave got the 409: focus stays in the title.
  await expect(title(page)).toBeFocused();
  await expect(statusText(page)).toHaveText("Not saved · changed in another tab");
  await expect(publish(page)).toBeDisabled();
  await expect(dock(page).getByRole("button", { name: "Schedule" })).toBeDisabled();
  await expect(title(page)).toHaveValue("Typed on the phone");
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("From the second tab");
  await context.close();
});

test("[BLG-053] offline on mobile pauses autosave and disables Publish and Schedule; back online it saves", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, `/admin/blog/${fixture.draftId}`);
  await readyEditor(page);
  await context.setOffline(true);
  await title(page).fill("Written offline on a phone");
  await expect(statusText(page)).toHaveText("Unsaved changes · offline");
  await expect(publish(page)).toBeDisabled();
  await expect(dock(page).getByRole("button", { name: "Schedule" })).toBeDisabled();
  await expect(appBar(page).getByRole("button", { name: "Preview" })).toBeDisabled();
  await page.waitForTimeout(3000);
  expect((await rowOf(fixture.draftId)).draft?.title).toBe(DRAFT_TITLE);
  await context.setOffline(false);
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("Written offline on a phone");
  await context.close();
});

test("[BLG-053] Write a post at /new on mobile: the first autosave creates the post; the eye is enabled after it", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/blog/new");
  await readyEditor(page);
  await expect(appBar(page).locator('[data-slot="mobile-app-bar-title"]')).toHaveText("New post");
  await expect(appBar(page).getByRole("button", { name: "Preview" })).toBeDisabled();
  await title(page).fill("A post from the phone");
  await expect(page).toHaveURL(/\/admin\/blog\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  await expect(appBar(page).getByRole("button", { name: "Preview" })).toBeEnabled();
  await context.close();
});

// ----- Content row (BLG-054) -----

test("[BLG-054] the mobile Content row reads '5 published · 1 draft' with the count 6 and matches Figma 108:4970 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/content");
  const row = page.locator('[data-slot="content-row"]', { hasText: "Blog" });
  await expect(row.locator('[data-slot="content-summary"]')).toHaveText("5 published · 1 draft");
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("6");
  await expect(row).toHaveAttribute("href", "/admin/blog");
  // Integration (2026-12-08): the undrawn Testimonials row now follows Blog, so Blog keeps its 1px bottom rule and
  // square corners; `108:4970` draws Blog as the card's last row (61 high, no rule, the card's rounded bottom corners).
  // The Content rows are fixed in code, so after proving the rule the test arranges the list as drawn: the rows after
  // Blog leave the DOM and the rule goes. A theme switch reloads the page, so this runs again after each one.
  await expect(row).toHaveCSS("border-bottom-width", "1px");
  const asDrawn = () =>
    row.evaluate((el) => {
      while (el.nextElementSibling) el.nextElementSibling.remove();
      (el as HTMLElement).style.borderBottomWidth = "0px";
    });
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await asDrawn();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-summary"]'), cf.summary, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await applyTheme(page, light);
  await expect(row).toBeVisible();
  await asDrawn();
  await expectScreenshotMatchesFigma(row, "content-row-blog", { iconBudget: 44 });
  await context.close();
});

test("[BLG-077] the mobile Content row counts every post and adds '· K scheduled' when a post is scheduled (strict Light/Dark)", async ({
  browser,
}) => {
  const { context, page } = await openMobile(browser, "/admin/content");
  const row = page.locator('[data-slot="content-row"]', { hasText: "Blog" });
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("6");
  await expect(row.locator('[data-slot="content-summary"]')).toHaveText("5 published · 1 draft");
  // Schedule the draft through the API (the cached count is revalidated by the write).
  await giveDraftExcerpt(fixture.draftId);
  const read = await context.request.get(`${prodOrigin}/api/admin/blog/${fixture.draftId}`);
  const { post } = (await read.json()) as { post: { version: number } };
  const at = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  at.setUTCMinutes(0, 0, 0);
  const res = await context.request.post(
    `${prodOrigin}/api/admin/blog/${fixture.draftId}/schedule`,
    { headers: { origin: prodOrigin }, data: { version: post.version, at: at.toISOString() } },
  );
  expect(res.status(), await res.text()).toBe(200);
  await page.reload();
  await expect(row.locator('[data-slot="content-summary"]')).toHaveText(
    "5 published · 0 drafts · 1 scheduled",
  );
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("6");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row.locator('[data-slot="content-summary"]'), cf.summary, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await context.close();
});

// ----- Accessibility (BLG-085, mobile) -----

test("[BLG-085] at 390 axe is clean on the list, the actions sheet, the editor, the settings, schedule and block sheets and the dialogs (Light, Dark)", async ({
  browser,
}) => {
  await giveDraftExcerpt(fixture.draftId);
  const { context, page } = await openMobile(browser, "/admin/blog");
  for (const theme of themes) {
    await page.goto(`${prodOrigin}/admin/blog`);
    await applyTheme(page, theme);
    await readyList(page);
    await axeClean(page, `list ${theme.mode}`);
    await card(page, SECOND)
      .getByRole("button", { name: `More actions for ${SECOND}` })
      .click();
    await expect(actionsSheet(page)).toBeVisible();
    await axeClean(page, `actions sheet ${theme.mode}`);
    await actionsSheet(page).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("dialog", { name: "Delete this post?" })).toBeVisible();
    await axeClean(page, `delete dialog ${theme.mode}`);
    await page.keyboard.press("Escape");

    await page.goto(`${prodOrigin}/admin/blog/${fixture.draftId}`);
    await readyEditor(page);
    await axeClean(page, `editor ${theme.mode}`);
    await page.getByRole("button", { name: "Post settings" }).click();
    await expect(settingsSheet(page)).toBeVisible();
    await axeClean(page, `settings sheet ${theme.mode}`);
    await settingsSheet(page).getByRole("button", { name: "Close" }).click();
    await dock(page).getByRole("button", { name: "Schedule" }).click();
    await expect(page.getByRole("dialog", { name: "Schedule post" })).toBeVisible();
    await axeClean(page, `schedule sheet ${theme.mode}`);
    await page.keyboard.press("Escape");
    await caretAtEnd(page, body(page).locator("p").first());
    await page.keyboard.press("Enter");
    await page.keyboard.press("/");
    await expect(page.getByRole("dialog", { name: "Insert block" })).toBeVisible();
    await axeClean(page, `block sheet ${theme.mode}`);
    await page.keyboard.press("Escape");
    await appBar(page).getByRole("link", { name: "Back" }).click();
    const leave = page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
    await expect(leave).toBeVisible();
    await axeClean(page, `leave dialog ${theme.mode}`);
    await leave.getByRole("button", { name: "Keep editing" }).click();
    await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  }
  await context.close();
});
