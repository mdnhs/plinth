import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, type TestOwner } from "../../src/features/auth/testing/owner";
import { blogEditorFigma as ef } from "../../src/features/blog/components/admin/blog-admin.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { blogPost, blogPostSlugRedirect, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";
import { dropdownMenuFigma } from "../../src/shared/ui/dropdown-menu/dropdown-menu.figma";
import { richTextEditorFigma as rf } from "../../src/shared/ui/rich-text-editor/rich-text-editor.figma";
import { statusBadgeFigma } from "../../src/shared/ui/status-badge/status-badge.figma";
import {
  DRAFT_META_DESCRIPTION,
  DRAFT_META_TITLE,
  DRAFT_TITLE,
  resetAdminBlog,
  type AdminBlogFixture,
} from "../fixtures/blog/admin";
import { mockUploads, openAdmin, pngFile, setStorage } from "../support/blog-admin";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
let fixture: AdminBlogFixture;

const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;
const dark = themes[1]!;
const MOD = process.platform === "darwin" ? "Meta" : "Control";
const PINNED = "Building a design system with shadcn/ui and Tailwind";
const SECOND = "Automating frontend work with Claude Code and MCP";

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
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
  only1440(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  fixture = await resetAdminBlog(db!);
  await setStorage(db!, "configured");
});

const editorOf = (id: string) => `/admin/blog/${id}`;
const bar = (page: Page) => page.locator('[data-slot="blog-editor-bar"]');
const title = (page: Page) => page.getByRole("textbox", { name: "Post title" });
const body = (page: Page) => page.getByRole("textbox", { name: "Post body" });
const settings = (page: Page) => page.locator('[data-slot="blog-settings"]');
const statusText = (page: Page) => page.locator('[data-slot="blog-save-status-text"]');
const publishButton = (page: Page) => page.locator('[data-slot="blog-editor-publish"]');
const floating = (page: Page) => page.getByRole("toolbar", { name: "Formatting" });

async function readyEditor(page: Page) {
  await expect(title(page)).toBeVisible();
  await expect(body(page)).toBeVisible();
}

async function rowOf(id: string) {
  const [row] = await db!.select().from(blogPost).where(eq(blogPost.id, id));
  return row!;
}

/** Makes the fixture draft publishable (an excerpt) through the database. */
async function giveDraftExcerpt(id: string, excerpt = "A short excerpt.") {
  const row = await rowOf(id);
  await db!
    .update(blogPost)
    .set({ draft: { ...row.draft!, excerpt } })
    .where(eq(blogPost.id, id));
}

// ----- Figma -----

test("[BLG-036] the editor bar matches Figma 98:3455 with the draft (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await expect(page.locator('[data-slot="blog-editor-back"]')).toHaveText("All posts");
  await expect(statusText(page)).toHaveText(/^Draft saved · .* · \d+ words$/);
  await expect(publishButton(page)).toHaveText("Publish");
  await expect(publishButton(page)).toHaveAttribute("aria-disabled", "true");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(bar(page), ef.bar, theme);
    await expectMatchesFigma(page.locator('[data-slot="blog-editor-back"]'), ef.back, theme);
    await expectMatchesFigma(page.locator('[data-slot="blog-save-status"]'), ef.saveStatus, theme);
    await expectMatchesFigma(statusText(page), ef.saveStatusText, theme);
    await expectMatchesFigma(page.locator('[data-slot="blog-editor-preview"]'), ef.preview, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="blog-editor-schedule"]'),
      ef.schedule,
      theme,
    );
    await expectMatchesFigma(publishButton(page), ef.publish, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await page.mouse.move(0, 0);
  // The sticky topbar's search card shadow falls on the bar: hidden for the capture. The status line is masked:
  // its text ("12 seconds ago · 412 words" in Figma) sets where the centred check icon sits; the strict layer pins it.
  await page.addStyleTag({ content: ".sticky.top-0 { visibility: hidden !important; }" });
  // Measured 99: calendar-03 is two-tone in Figma (as in the Experience Basics card) and the 16px view icon.
  await expectScreenshotMatchesFigma(bar(page), "blog-editor-bar", {
    iconBudget: 31,
    maskElements: [page.locator('[data-slot="blog-save-status"]')],
  });
  await context.close();
});

test("[BLG-037] the writing canvas: cover drop and title match Figma 98:3499 / 98:3505 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const canvas = page.locator('[data-slot="blog-writing-canvas"]');
  const drop = page.locator('[data-slot="blog-cover-drop"]');
  await expect(drop).toHaveText("Add a cover image (optional) — drop a file or paste a link");
  await expect(title(page)).toHaveValue(DRAFT_TITLE);
  await expect(title(page)).toHaveAttribute("placeholder", "Post title");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(canvas, ef.canvas, theme);
    await expectMatchesFigma(drop, ef.coverDrop, theme);
    await expectMatchesFigma(title(page), ef.title, theme);
    await expectMatchesFigma(body(page).locator("p").first(), rf.canvasParagraph, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await page.mouse.move(0, 0);
  // The dashed `border-strong` stroke: Figma and Chrome lay the dashes out differently along the whole 1,608 px
  // perimeter (measured 526 with the icon); the style itself is asserted here and the box by the strict layer.
  expect(await drop.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
  await expectScreenshotMatchesFigma(drop, "blog-cover-drop", { iconBudget: 12, extraBudget: 520 });
  await context.close();
});

test("[BLG-039] the settings column matches Figma 98:3527 with the draft (strict Light/Dark/violet)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const column = settings(page);
  await expect(column.getByRole("textbox", { name: "URL slug" })).toHaveValue(
    "zustand-vs-redux-booking-flow",
  );
  await expect(column.locator('[data-slot="blog-publish-date-box"]')).toContainText(
    "When I click Publish",
  );
  await expect(column.locator('[data-slot="textarea-counter"]').first()).toHaveText("0 / 160");
  await expect(column.locator('[data-slot="blog-tags-box"]')).toContainText("State management");
  await expect(column.getByRole("switch", { name: "Pin to top of Blog" })).not.toBeChecked();
  await expect(column.getByRole("switch", { name: "Show on homepage" })).toBeChecked();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(column, ef.settings, theme);
    await expectMatchesFigma(
      column.getByRole("heading", { name: "Post settings" }),
      ef.settingsTitle,
      theme,
    );
    await expectMatchesFigma(
      column.locator('[data-slot="blog-settings-status"]'),
      ef.statusRow,
      theme,
    );
    await expectMatchesFigma(
      column.locator('[data-slot="blog-settings-status"] [data-slot="status-badge"]'),
      { ...statusBadgeFigma.draft, width: undefined },
      theme,
    );
    await expectMatchesFigma(column.getByRole("textbox", { name: "URL slug" }), ef.slugBox, theme);
    await expectMatchesFigma(
      column.locator('[data-slot="blog-publish-date"]'),
      ef.publishDate,
      theme,
    );
    await expectMatchesFigma(
      column.locator('[data-slot="blog-publish-date-box"]'),
      ef.publishDateBox,
      theme,
    );
    await expectMatchesFigma(
      column.getByRole("textbox", { name: "Excerpt" }),
      ef.excerptBox,
      theme,
    );
    await expectMatchesFigma(column.locator('[data-slot="blog-tags-box"]'), ef.chipBox, theme);
    await expectMatchesFigma(column.locator('[data-slot="blog-options"]'), ef.options, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await page.mouse.move(0, 0);
  await expectScreenshotMatchesFigma(
    column.locator('[data-slot="blog-slug"] [data-slot="input-field"]'),
    "blog-field-slug",
    // Measured 58: the 16px link-01 and the radius-8 box's corners (a child of the captured field, so outside the
    // corner allowance; the box radius is strict above).
    { iconBudget: 20, extraBudget: 24 },
  );
  await expectScreenshotMatchesFigma(
    column.locator('[data-slot="blog-publish-date"]'),
    "blog-field-publish-date",
    // Measured 98: calendar-03 is two-tone in Figma, the chevron, and the box's radius-8 corners (a child).
    { iconBudget: 40, extraBudget: 24 },
  );
  await expectScreenshotMatchesFigma(column.locator('[data-slot="blog-options"]'), "blog-options", {
    iconBudget: 8,
  });
  await context.close();
});

test("[BLG-040] Search & sharing matches Figma 2094:16890 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const sharing = page.locator('[data-slot="blog-sharing"]');
  await expect(sharing.getByRole("textbox", { name: "Meta title" })).toHaveValue(DRAFT_META_TITLE);
  await expect(sharing.getByRole("textbox", { name: "Meta description" })).toHaveValue(
    DRAFT_META_DESCRIPTION,
  );
  await expect(sharing).toContainText("49 / 60");
  await expect(sharing).toContainText("104 / 160");
  await expect(sharing).toContainText("Leave empty to use the excerpt.");
  await expect(sharing).toContainText("Auto-generated from the title");
  await expect(sharing.locator('[data-slot="blog-og-card"]')).toContainText(DRAFT_TITLE);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(sharing, ef.sharing, theme);
    await expectMatchesFigma(
      sharing.getByRole("heading", { name: "Search & sharing" }),
      ef.sharingTitle,
      theme,
    );
    await expectMatchesFigma(
      sharing.locator('[data-slot="textarea-field"]').first(),
      ef.metaTitle,
      theme,
    );
    await expectMatchesFigma(sharing.locator('[data-slot="blog-og-card"]'), ef.ogCard, theme);
    await expectMatchesFigma(sharing.getByRole("button", { name: "Upload" }), ef.ogUpload, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await page.mouse.move(0, 0);
  // The OG card's drawn background is the Marketing pattern (Figma vectors), not reproduced: masked; its box,
  // radius and fill are pinned by the strict layer.
  // Measured 20: upload-04 at 16px.
  await expectScreenshotMatchesFigma(sharing, "blog-sharing", {
    iconBudget: 12,
    maskElements: [sharing.locator('[data-slot="blog-og-card"]')],
  });
  await context.close();
});

test("[BLG-045] Before publishing shows the drawn mixed state 98:3597 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const checks = page.locator('[data-slot="blog-before-publishing"]');
  const check = (id: string) => checks.locator(`[data-check="${id}"]`);
  await expect(check("title")).toHaveAttribute("data-met", "true");
  await expect(check("words")).toHaveAttribute("data-met", "true");
  await expect(check("excerpt")).toHaveAttribute("data-met", "false");
  await expect(check("cover")).toHaveAttribute("data-met", "false");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await expectMatchesFigma(checks, ef.checks, theme);
    await expectMatchesFigma(checks.getByRole("heading"), ef.checksTitle, theme);
    await expectMatchesFigma(check("title"), ef.checkMet, theme);
    await expectMatchesFigma(check("excerpt"), ef.checkBlocking, theme);
    await expectMatchesFigma(check("cover"), ef.checkAdvisory, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await expectScreenshotMatchesFigma(checks, "blog-before-publishing", { iconBudget: 12 });
  // The word count updates as the owner types: emptying the body fails "At least 300 words".
  await body(page).click();
  await page.keyboard.press(`${MOD}+a`);
  await page.keyboard.press("Backspace");
  await expect(check("words")).toHaveAttribute("data-met", "false");
  await context.close();
});

// ----- Journeys -----

test("[BLG-003] Write a post: nothing is created on load; the first autosave creates it and the URL becomes /admin/blog/<id>", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await page.getByRole("link", { name: "Write a post" }).click();
  await expect(page).toHaveURL(/\/admin\/blog\/new$/);
  await readyEditor(page);
  const before = (await db!.select({ id: blogPost.id }).from(blogPost)).length;
  await page.waitForTimeout(3000);
  expect((await db!.select({ id: blogPost.id }).from(blogPost)).length).toBe(before);
  // The browser zone is stored by the first save (OD-189) when the site has none.
  await db!.update(siteSettings).set({ timeZone: null }).where(eq(siteSettings.id, 1));
  await title(page).fill("A brand new post");
  await expect(statusText(page)).toHaveText("Saving…", { timeout: 5000 });
  await expect(statusText(page)).toHaveText(/^Draft saved · .* · 0 words$/, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/admin\/blog\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const row = await rowOf(id);
  expect(row.status).toBe("draft");
  expect(row.draft?.title).toBe("A brand new post");
  expect(row.slug).toBe("a-brand-new-post");
  const [settingsRow] = await db!.select().from(siteSettings).where(eq(siteSettings.id, 1));
  expect(settingsRow!.timeZone).toBeTruthy();
  // Body words are counted in the status line.
  await body(page).click();
  await page.keyboard.type("One two three four.");
  await expect(statusText(page)).toHaveText(/^Draft saved · .* · 4 words$/, { timeout: 15_000 });
  await context.close();
});

test("[BLG-039] the slug follows the title until edited; a taken slug is refused inline on Publish", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog/new");
  await readyEditor(page);
  const slug = settings(page).getByRole("textbox", { name: "URL slug" });
  await title(page).fill("Zustand: a booking flow");
  await expect(slug).toHaveValue("zustand-a-booking-flow");
  await expect(settings(page)).toContainText("/blog/zustand-a-booking-flow");
  await slug.fill("my-own-slug");
  await title(page).fill("Something else entirely");
  await expect(slug).toHaveValue("my-own-slug");
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  // A published post's slug changed to a live slug: Publish answers slug_taken at the field.
  const second = fixture.ids.get(SECOND)!;
  await page.goto(`${prodOrigin}${editorOf(second)}`);
  await readyEditor(page);
  const live = settings(page).getByRole("textbox", { name: "URL slug" });
  await live.fill("building-a-design-system-with-shadcn-ui-and-tailwind");
  await live.blur();
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  await publishButton(page).click();
  await expect(settings(page)).toContainText("Another post already uses this URL");
  await expect(live).toBeFocused();
  await context.close();
});

test("[BLG-039] the excerpt counter, tags (add, remove, suggest, at most 5) and the pin helper", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const excerpt = settings(page).getByRole("textbox", { name: "Excerpt" });
  await excerpt.fill("Small stores for a big flow.");
  await expect(settings(page).locator('[data-slot="textarea-counter"]').first()).toHaveText(
    "28 / 160",
  );
  const tagInput = page.locator('[data-slot="blog-tags-box"] input');
  // Backspace removes the last chip, × removes one.
  await tagInput.click();
  await page.keyboard.press("Backspace");
  await expect(page.locator('[data-slot="blog-tags-box"]')).not.toContainText("React");
  // Suggestions are the tags in use.
  await tagInput.fill("Desi");
  await page.getByRole("button", { name: "Add Design Systems" }).click();
  for (const tag of ["One", "Two", "Three"]) {
    await tagInput.fill(tag);
    await page.keyboard.press("Enter");
  }
  await expect(page.locator('[data-slot="blog-tags-box"] [data-slot="chip"]')).toHaveCount(5);
  await expect(tagInput).toBeDisabled();
  await page.getByRole("button", { name: "Remove One" }).click();
  await expect(page.locator('[data-slot="blog-tags-box"] [data-slot="chip"]')).toHaveCount(4);
  // Pinning while another post is pinned.
  await settings(page).getByRole("switch", { name: "Pin to top of Blog" }).click();
  await expect(settings(page)).toContainText(
    `Replaces “${PINNED}” as the pinned post when you publish or schedule.`,
  );
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  const row = await rowOf(fixture.draftId);
  expect(row.draft?.tags).toEqual(["State management", "Design Systems", "Two", "Three"]);
  expect(row.draft?.excerpt).toBe("Small stores for a big flow.");
  await context.close();
});

test("[BLG-042] a blocked Publish focuses the excerpt; Publish then toasts with View, the badge reads Published and the list shows the date", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  // Drawn at 50% and `aria-disabled` (Playwright treats that as disabled), but still pressable (BLG-042).
  await publishButton(page).click({ force: true });
  await expect(page.locator('[data-slot="blog-publish-summary"]')).toHaveText(
    "Fix 1 thing before publishing",
  );
  await expect(page.locator('[data-slot="blog-before-publishing"]')).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  const excerpt = settings(page).getByRole("textbox", { name: "Excerpt" });
  await expect(excerpt).toBeFocused();
  await excerpt.fill("Small stores for a big flow.");
  await publishButton(page).click();
  const toastEl = page.locator('[data-slot="toast"]').filter({ hasText: "Post published" });
  await expect(toastEl).toBeVisible();
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    toastEl.getByRole("button", { name: "View" }).click(),
  ]);
  expect(popup.url()).toContain("/blog/zustand-vs-redux-booking-flow");
  await popup.close();
  await expect(
    settings(page).locator('[data-slot="blog-settings-status"] [data-slot="status-badge"]'),
  ).toHaveText("Published");
  await expect(page.locator('[data-slot="blog-editor-schedule"]')).toHaveCount(0);
  await expect(publishButton(page)).toHaveText("Publish changes");
  await expect(publishButton(page)).toBeDisabled();
  await page.goto(`${prodOrigin}/admin/blog`);
  const listRow = page.locator('[data-slot="blog-row"]').filter({ hasText: DRAFT_TITLE });
  const today = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date());
  await expect(listRow.locator('[data-slot="blog-row-meta"]')).toHaveText(`${today} · 2 min read`);
  await expect(listRow.locator('[data-slot="status-badge"]')).toHaveText("Published");
  await context.close();
});

test("[BLG-043] Publish date in the past backdates the post", async ({ browser }) => {
  await giveDraftExcerpt(fixture.draftId);
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await page.locator('[data-slot="blog-publish-date-box"]').click();
  const popover = page.locator('[data-slot="blog-schedule-popover"]');
  await popover.getByLabel("Date").fill("2026-03-04");
  await popover.getByLabel("Time").selectOption("10:15");
  await popover.getByRole("button", { name: "Set date" }).click();
  await expect(page.locator('[data-slot="blog-publish-date-box"]')).toContainText(
    "Mar 04, 2026 · 10:15",
  );
  await publishButton(page).click();
  await expect(page.getByText("Post published")).toBeVisible();
  const row = await rowOf(fixture.draftId);
  expect(row.publishedAt?.toISOString()).toBe("2026-03-04T10:15:00.000Z");
  await context.close();
});

test("[BLG-043] Schedule with the popover: inline error for the past, the toast, Scheduled, Unschedule; the list reads 'Scheduled for …'", async ({
  browser,
}) => {
  await giveDraftExcerpt(fixture.draftId);
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await page.locator('[data-slot="blog-editor-schedule"]').click();
  const popover = page.locator('[data-slot="blog-schedule-popover"]');
  await expect(popover).toContainText("Times are in UTC");
  await page.keyboard.press("Escape");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    await page.locator('[data-slot="blog-editor-schedule"]').click();
    await expectMatchesFigma(popover, ef.popover, theme);
    await page.keyboard.press("Escape");
  }
  await applyTheme(page, light);
  await readyEditor(page);
  await page.locator('[data-slot="blog-editor-schedule"]').click();
  await popover.getByLabel("Date").fill("2020-01-01");
  await popover.getByRole("button", { name: "Schedule post" }).click();
  await expect(popover.locator('[data-slot="blog-schedule-error"]')).toHaveText(
    "Choose a time at least 1 minute ahead",
  );
  const next = new Date(Date.now() + 3 * 24 * 3600_000);
  const date = next.toISOString().slice(0, 10);
  await popover.getByLabel("Date").fill(date);
  await popover.getByLabel("Time").selectOption("09:00");
  await popover.getByRole("button", { name: "Schedule post" }).click();
  const label = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T09:00:00Z`));
  await expect(page.getByText(`Post scheduled for ${label} · 09:00`)).toBeVisible();
  await expect(
    settings(page).locator('[data-slot="blog-settings-status"] [data-slot="status-badge"]'),
  ).toHaveText("Scheduled");
  await expect(page.locator('[data-slot="blog-editor-unschedule"]')).toBeVisible();
  await page.goto(`${prodOrigin}/admin/blog`);
  const listRow = page.locator('[data-slot="blog-row"]').filter({ hasText: DRAFT_TITLE });
  await expect(listRow.locator('[data-slot="blog-row-meta"]')).toHaveText(
    `Scheduled for ${label} · 09:00 · 2 min read`,
  );
  await page.goto(`${prodOrigin}${editorOf(fixture.draftId)}`);
  await readyEditor(page);
  await page.locator('[data-slot="blog-editor-unschedule"]').click();
  await expect(page.getByText("Post unscheduled")).toBeVisible();
  await expect(
    settings(page).locator('[data-slot="blog-settings-status"] [data-slot="status-badge"]'),
  ).toHaveText("Draft");
  await expect(page.locator('[data-slot="blog-editor-schedule"]')).toBeVisible();
  await context.close();
});

test("[BLG-044] Preview saves, then opens the preview page with the banner and the draft text", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await title(page).fill("Zustand vs Redux, previewed");
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    page.locator('[data-slot="blog-editor-preview"]').click(),
  ]);
  await popup.waitForURL(/\/admin\/blog\/[0-9a-f-]+\/preview$/);
  await expect(popup.locator('[data-slot="blog-preview-banner"]')).toHaveText(
    "Preview · Not published",
  );
  await expect(popup.getByRole("heading", { level: 1 })).toHaveText("Zustand vs Redux, previewed");
  expect(await popup.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
  await expect(popup.getByRole("button", { name: "Copy link" })).toBeDisabled();
  for (const theme of [light, dark]) {
    await applyTheme(popup, theme);
    await expect(popup.locator('[data-slot="blog-preview-banner"]')).toBeVisible();
    await expectMatchesFigma(
      popup.locator('[data-slot="blog-preview-banner"]'),
      ef.previewBanner,
      theme,
    );
    expect((await new AxeBuilder({ page: popup }).analyze()).violations).toEqual([]);
  }
  // Owner-only: without a session it redirects to sign-in.
  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto(`${prodOrigin}${editorOf(fixture.draftId)}/preview`);
  await expect(anonPage).toHaveURL(/\/admin\/sign-in/);
  await anon.close();
  await context.close();
});

test("[BLG-038] the floating toolbar formats a selection; Alt+F10 reaches it; Mod-K opens Link only over a selection", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  const first = body(page).locator("p").first();
  await first.click({ position: { x: 2, y: 12 } });
  await page.keyboard.press("Home");
  await expect(floating(page)).toHaveCount(0);
  // Mod-K with a caret is the admin search's (⌘K), never the link popover.
  const search = page.getByRole("combobox", { name: "Search or jump to admin pages" });
  await page.keyboard.press(`${MOD}+k`);
  await expect(search).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Link" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await first.click({ position: { x: 2, y: 12 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(floating(page)).toBeVisible();
  await floating(page).getByRole("button", { name: "Bold", exact: true }).click();
  await expect(first.locator("strong").first()).toHaveCount(1);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await readyEditor(page);
    const p = body(page).locator("p").first();
    await p.click({ position: { x: 2, y: 12 } });
    await page.keyboard.press("Home");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
    await expectMatchesFigma(floating(page), rf.floatingToolbar, theme);
  }
  await applyTheme(page, light);
  await readyEditor(page);
  const p = body(page).locator("p").first();
  await p.click({ position: { x: 2, y: 12 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(floating(page)).toBeVisible();
  await page.keyboard.press("Alt+F10");
  await expect(floating(page).getByRole("button", { name: "Heading" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(body(page)).toBeFocused();
  // Over a selection Mod-K is the editor's: the Link popover, and the admin search keeps its focus away.
  await page.keyboard.press(`${MOD}+k`);
  const link = page.getByRole("dialog", { name: "Link" });
  await expect(link).toBeVisible();
  await expect(search).not.toBeFocused();
  await link.getByRole("textbox", { name: "Link URL" }).fill("https://example.com/state");
  await link.getByRole("button", { name: "Apply" }).click();
  await expect(p.locator("a").first()).toHaveAttribute("href", "https://example.com/state");
  await context.close();
});

test('[BLG-038] the "/" menu Image item uploads an inline image (kind inline) into the body', async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  const log = await mockUploads(page);
  await readyEditor(page);
  await body(page).locator("p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-slot="rich-text-slash-hint"]')).toBeVisible();
  await page.keyboard.press("/");
  const menu = page.getByRole("menu").filter({ hasText: "Subheading" });
  await expect(menu).toBeVisible();
  for (const theme of [light, dark]) {
    await expectMatchesFigma(menu, { ...dropdownMenuFigma.content, height: undefined }, theme);
    expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual(
      [],
    );
    if (theme === light) {
      await page.keyboard.press("Escape");
      await page.keyboard.press("Backspace");
      await applyTheme(page, dark);
      await readyEditor(page);
      await body(page).locator("p").last().click();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("/");
    }
  }
  await menu.getByRole("menuitem", { name: "Image" }).click();
  const dialog = page.getByRole("dialog", { name: "Image" });
  await expect(dialog).toBeVisible();
  await dialog
    .locator('[data-slot="rich-text-image-file"]')
    .setInputFiles(await pngFile("diagram.png"));
  await dialog.getByRole("textbox", { name: "Alt text" }).fill("A store diagram");
  await dialog.getByRole("button", { name: "Insert image" }).click();
  const img = body(page).locator("img[alt='A store diagram']");
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /-w1600\.webp$/);
  expect(log.process.map((p) => p.kind)).toEqual(["inline"]);
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  const row = await rowOf(fixture.draftId);
  expect(JSON.stringify(row.draft?.body)).toContain("-w1600.webp");
  await context.close();
});

test("[BLG-037] the cover: upload by the drop's file picker, alt text, replace and remove", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  const log = await mockUploads(page);
  await readyEditor(page);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.locator('[data-slot="blog-cover-drop"]').click(),
  ]);
  await chooser.setFiles(await pngFile("cover.png"));
  const cover = page.locator('[data-slot="blog-cover"]');
  await expect(cover.locator("img")).toHaveAttribute("src", /-w960\.webp$/);
  await cover.getByRole("textbox", { name: "Alt text" }).fill("A booking flow");
  await expect(cover.getByRole("textbox", { name: "Alt text" })).toHaveAttribute(
    "placeholder",
    "Describe the image for screen readers",
  );
  await cover.getByRole("textbox", { name: "Alt text" }).blur();
  const [again] = await Promise.all([
    page.waitForEvent("filechooser"),
    cover.getByRole("button", { name: "Replace" }).click(),
  ]);
  await again.setFiles(await pngFile("cover-2.png"));
  await expect.poll(() => log.process.length).toBe(2);
  expect(log.process.map((p) => p.kind)).toEqual(["cover", "cover"]);
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  let row = await rowOf(fixture.draftId);
  expect(row.draft?.coverKey).toMatch(/-w1600\.webp$/);
  expect(row.draft?.coverAlt).toBe("A booking flow");
  await cover.getByRole("button", { name: "Remove" }).click();
  await expect(page.locator('[data-slot="blog-cover-drop"]')).toBeVisible();
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  row = await rowOf(fixture.draftId);
  expect(row.draft?.coverKey).toBeNull();
  // The share image goes through kind "og".
  const [og] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.locator('[data-slot="blog-sharing"]').getByRole("button", { name: "Upload" }).click(),
  ]);
  await og.setFiles(await pngFile("share.png"));
  await expect(page.locator('[data-slot="blog-og-source"]')).toContainText("share.png");
  expect(log.process.at(-1)?.kind).toBe("og");
  await context.close();
});

test("[BLG-014] storage not configured disables the cover drop, the image tool and the share upload, with the settings link", async ({
  browser,
}) => {
  await setStorage(db!, "none");
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await expect(page.locator('[data-slot="blog-cover-drop"]')).toBeDisabled();
  await expect(
    page.locator('[data-slot="blog-sharing"]').getByRole("button", { name: "Upload" }),
  ).toBeDisabled();
  await expect(
    page
      .locator('[data-slot="blog-storage-warning"]')
      .getByRole("link", { name: "Configure Storage" }),
  ).toHaveAttribute("href", "/admin/settings#storage");
  await body(page).locator("p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  await expect(page.getByRole("menuitem", { name: "Image" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await context.close();
});

test("[BLG-041] a change from a second tab: 409 stops autosave and keeps the text; Reload loads the latest", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  // The second tab saves first.
  const read = await context.request.get(`${prodOrigin}/api/admin/blog/${fixture.draftId}`);
  const { post } = (await read.json()) as {
    post: { version: number; editing: Record<string, unknown> };
  };
  const other = await context.request.put(`${prodOrigin}/api/admin/blog/${fixture.draftId}/draft`, {
    headers: { origin: prodOrigin },
    data: { version: post.version, post: { ...post.editing, title: "From the second tab" } },
  });
  expect(other.status()).toBe(200);
  await title(page).fill("Typed in the first tab");
  const alert = page.locator('[data-slot="blog-conflict"]');
  await expect(alert).toHaveText(/This post changed in another tab\. Reload to see the latest\./, {
    timeout: 15_000,
  });
  for (const theme of themes.slice(0, 2)) {
    await expectMatchesFigma(alert, ef.conflict, theme);
    if (theme === light) {
      await page.evaluate(() => document.documentElement.classList.add("dark"));
    }
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  // A background autosave got the 409: focus stays in the title and typing goes on (C1).
  await expect(title(page)).toBeFocused();
  await page.keyboard.type(" and on");
  await expect(title(page)).toHaveValue("Typed in the first tab and on");
  await title(page).fill("Typed in the first tab, still");
  await page.waitForTimeout(3500);
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("From the second tab");
  await expect(title(page)).toHaveValue("Typed in the first tab, still");
  await alert.getByRole("button", { name: "Reload" }).click();
  // The unsaved edits would go: Reload asks first.
  const confirm = page.getByRole("dialog", { name: "Reload the latest version?" });
  await confirm.getByRole("button", { name: "Reload" }).click();
  await expect(title(page)).toHaveValue("From the second tab");
  await expect(alert).toHaveCount(0);
  await context.close();
});

test("[BLG-041] offline pauses autosave and disables Publish and Schedule; back online it saves", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await context.setOffline(true);
  await title(page).fill("Written offline");
  await expect(statusText(page)).toHaveText("Unsaved changes · offline");
  await expect(publishButton(page)).toBeDisabled();
  await expect(page.locator('[data-slot="blog-editor-schedule"]')).toBeDisabled();
  await page.waitForTimeout(3000);
  expect((await rowOf(fixture.draftId)).draft?.title).toBe(DRAFT_TITLE);
  await context.setOffline(false);
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  expect((await rowOf(fixture.draftId)).draft?.title).toBe("Written offline");
  await context.close();
});

test("[BLG-041] leaving with a pending save opens the leave dialog; a saved editor leaves at once", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  await title(page).fill("Not saved yet");
  await page.locator('[data-slot="blog-editor-back"]').click();
  const leave = page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
  await expect(leave).toBeVisible();
  for (const theme of [light]) {
    await expectMatchesFigma(
      leave,
      { width: dialogFigma.content.width, radius: dialogFigma.content.radius },
      theme,
    );
  }
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual(
    [],
  );
  await leave.getByRole("button", { name: "Keep editing" }).click();
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  await page.locator('[data-slot="blog-editor-back"]').click();
  await expect(page).toHaveURL(/\/admin\/blog$/);
  await context.close();
});

test("[BLG-041] a 401 on a save redirects to sign-in", async ({ browser }) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  await readyEditor(page);
  // The session ends (its cookies go), so the next save answers 401 for real.
  await context.clearCookies();
  // The unsaved text keeps the browser's "Leave site?" guard (beforeunload); the owner confirms leaving.
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.accept();
  });
  const saved = page.waitForResponse((res) => res.url().endsWith("/draft"));
  await title(page).fill("After the session ended");
  expect((await saved).status()).toBe(401);
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=.*reason=expired/, { timeout: 15_000 });
  expect(dialogs).toEqual(["beforeunload"]);
  await context.close();
});

test("[BLG-046] the editor's ⋯ menu deletes the post and goes back to the list with the toast", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.ids.get(SECOND)!));
  await readyEditor(page);
  await settings(page).locator('[data-slot="blog-row-menu-trigger"]').click();
  const menu = page.locator('[data-slot="blog-row-menu"]');
  await expect(menu.getByRole("menuitem")).toHaveText([
    "View on site",
    "Copy link",
    "Duplicate",
    "Move to drafts",
    "Delete",
  ]);
  await menu.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog").filter({ hasText: "Delete this post?" });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/blog$/);
  await expect(page.getByText("Post deleted")).toBeVisible();
  await expect(page.locator('[data-slot="blog-row"]').filter({ hasText: SECOND })).toHaveCount(0);
  await context.close();
});

test("[BLG-046] the editor's ⋯ Discard draft drops the saved draft and shows the published post", async ({
  browser,
}) => {
  const id = fixture.ids.get(SECOND)!;
  const { context, page } = await openAdmin(browser, owner!, editorOf(id));
  await readyEditor(page);
  await title(page).fill(`${SECOND}, rewritten`);
  await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
  await expect(settings(page).locator('[data-slot="blog-settings-status"]')).toContainText(
    "Unpublished changes",
  );
  await settings(page).locator('[data-slot="blog-row-menu-trigger"]').click();
  await page
    .locator('[data-slot="blog-row-menu"]')
    .getByRole("menuitem", { name: "Discard draft" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Discard/ })
    .click();
  await expect(page.getByText("Draft discarded")).toBeVisible();
  await expect(title(page)).toHaveValue(SECOND);
  await expect(settings(page).locator('[data-slot="blog-settings-status"]')).not.toContainText(
    "Unpublished changes",
  );
  expect((await rowOf(id)).draft).toBeNull();
  await context.close();
});

test("[BLG-042] a post written at /new publishes straight away and stays in the editor", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog/new");
  await readyEditor(page);
  await title(page).fill("Published from new");
  await settings(page)
    .getByRole("textbox", { name: "Excerpt" })
    .fill("Straight from the new page.");
  await body(page).click();
  await page.keyboard.type("A few words for the body.");
  await publishButton(page).click();
  await expect(page.getByText("Post published")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/blog\/[0-9a-f-]{36}$/);
  await expect(title(page)).toHaveValue("Published from new");
  await expect(
    settings(page).locator('[data-slot="blog-settings-status"] [data-slot="status-badge"]'),
  ).toHaveText("Published");
  const id = page.url().split("/").pop()!;
  const row = await rowOf(id);
  expect(row.status).toBe("published");
  expect(row.title).toBe("Published from new");
  await page.reload();
  await expect(title(page)).toHaveValue("Published from new");
  await context.close();
});

test("[BLG-036] an unknown id renders 'This post no longer exists' with a link to the list", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(
    browser,
    owner!,
    "/admin/blog/00000000-0000-4000-8000-00000000dead",
  );
  await expect(page.getByText("This post no longer exists")).toBeVisible();
  await expect(page.getByRole("link", { name: "All posts" })).toHaveAttribute(
    "href",
    "/admin/blog",
  );
  await context.close();
});

test("[BLG-079] the SEO action's ?focus=meta-title lands on Meta title", async ({ browser }) => {
  const { context, page } = await openAdmin(
    browser,
    owner!,
    `${editorOf(fixture.ids.get(PINNED)!)}?focus=meta-title`,
  );
  await readyEditor(page);
  await expect(page.getByRole("textbox", { name: "Meta title" })).toBeFocused();
  await context.close();
});

test("[BLG-085] the empty and the draft editor and the schedule popover are axe clean in Light and Dark; fields are labelled", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog/new");
  await readyEditor(page);
  await expect(body(page)).toHaveAttribute("aria-multiline", "true");
  await expect(page.locator('[data-slot="blog-save-status"] [role="status"]')).toHaveAttribute(
    "aria-live",
    "polite",
  );
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await readyEditor(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await giveDraftExcerpt(fixture.draftId);
  await page.goto(`${prodOrigin}${editorOf(fixture.draftId)}`);
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await readyEditor(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.locator('[data-slot="blog-editor-schedule"]').click();
    await expect(page.locator('[data-slot="blog-schedule-popover"]')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[data-slot="blog-schedule-popover"]').analyze())
        .violations,
    ).toEqual([]);
    await page.keyboard.press("Escape");
  }
  await context.close();
});

test("[BLG-085] the slash menu, the preview, and the leave and delete dialogs of the editor are axe clean in Light and Dark", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId));
  for (const theme of [light, dark]) {
    await page.goto(`${prodOrigin}${editorOf(fixture.draftId)}`);
    await applyTheme(page, theme);
    await readyEditor(page);
    await body(page).locator("p").last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-slot="rich-text-slash-hint"]')).toBeVisible();
    await page.keyboard.press("/");
    await expect(page.getByRole("menu").filter({ hasText: "Subheading" })).toBeVisible();
    // Radix hides the rest of the page while a modal menu or dialog is open (as the other specs, the open layer).
    expect(
      (await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations,
      `slash ${theme.mode}`,
    ).toEqual([]);
    // Escape types the "/": a pending save, so All posts asks first.
    await page.keyboard.press("Escape");
    await page.locator('[data-slot="blog-editor-back"]').click();
    const leave = page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
    await expect(leave).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations,
      `leave ${theme.mode}`,
    ).toEqual([]);
    await leave.getByRole("button", { name: "Keep editing" }).click();
    await expect(statusText(page)).toHaveText(/^Draft saved/, { timeout: 15_000 });
    await settings(page)
      .getByRole("button", { name: /^More actions for / })
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete this post?" });
    await expect(confirm).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations,
      `delete ${theme.mode}`,
    ).toEqual([]);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    const preview = await context.newPage();
    await preview.goto(`${prodOrigin}${editorOf(fixture.draftId)}/preview`);
    await expect(preview.locator('[data-slot="blog-preview-banner"]')).toBeVisible();
    expect(
      (await new AxeBuilder({ page: preview }).analyze()).violations,
      `preview ${theme.mode}`,
    ).toEqual([]);
    await preview.close();
  }
  await context.close();
});

test("[BLG-036] at 1920 the editor spans the content width: canvas and the 340 settings column, no overflow", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, editorOf(fixture.draftId), {
    width: 1920,
    height: 1080,
  });
  await readyEditor(page);
  const barBox = await bar(page).boundingBox();
  const column = await settings(page).boundingBox();
  const canvas = await page.locator('[data-slot="blog-writing-canvas"]').boundingBox();
  expect(Math.round(barBox!.width)).toBe(1920 - 256);
  expect(Math.round(column!.width)).toBe(340);
  expect(Math.round(canvas!.width)).toBe(1920 - 256 - 340);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await context.close();
});
