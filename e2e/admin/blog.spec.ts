import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, type TestOwner } from "../../src/features/auth/testing/owner";
import { blogListFigma as lf } from "../../src/features/blog/components/admin/blog-admin.figma";
import { sectionsFigma } from "../../src/features/sections/components/sections.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { blogPost, blogPostSlugRedirect, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";
import { dropdownMenuFigma } from "../../src/shared/ui/dropdown-menu/dropdown-menu.figma";
import { emptyStateFigma } from "../../src/shared/ui/empty-state/empty-state.figma";
import { statusBadgeFigma } from "../../src/shared/ui/status-badge/status-badge.figma";
import { DRAFT_TITLE, resetAdminBlog, type AdminBlogFixture } from "../fixtures/blog/admin";
import { openAdmin, setStorage } from "../support/blog-admin";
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

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Blog", level: 1 })).toBeVisible();
}

const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const row = (page: Page, title: string) =>
  page.locator('[data-slot="blog-row"]').filter({
    has: page.locator('[data-slot="blog-row-title"]', { hasText: exactly(title) }),
  });

// ----- Figma -----

test("[BLG-030] the header and the toolbar match Figma 98:3191 / 98:3196 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  const header = page.locator('[data-slot="blog-list-header"]');
  const toolbar = page.locator('[data-slot="blog-list-toolbar"]');
  await expect(page.getByRole("tab", { name: /All/ })).toContainText("6");
  await expect(page.getByRole("tab", { name: /Published/ })).toContainText("5");
  await expect(page.getByRole("tab", { name: /Scheduled/ })).toContainText("0");
  await expect(page.getByRole("tab", { name: /Drafts/ })).toContainText("1");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(header, lf.header, theme);
    await expectMatchesFigma(header.getByRole("heading", { level: 1 }), lf.title, theme);
    await expectMatchesFigma(header.locator("p"), lf.description, theme);
    await expectMatchesFigma(page.locator('[data-slot="blog-write"]'), lf.write, theme);
    await expectMatchesFigma(toolbar, lf.toolbar, theme);
    await expectMatchesFigma(toolbar.getByRole("search"), lf.search, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  // Measured 24: the 16px pencil-edit-02 on Figma's half pixels.
  await expectScreenshotMatchesFigma(header, "blog-list-header", { iconBudget: 20 });
  // Measured 23 outside the corners: the 16px search-01 and the count pills' edges (tab widths pinned).
  await expectScreenshotMatchesFigma(toolbar, "blog-list-toolbar", { iconBudget: 16 });
  await context.close();
});

test("[BLG-031] the pinned, published and draft rows match Figma 98:3221 / 98:3245 / 98:3289 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  await resetAdminBlog(db!, { extraPublished: 0 });
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  const rows = page.locator('[data-slot="blog-row"]');
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText(PINNED);
  await expect(rows.nth(1)).toContainText(SECOND);
  await expect(rows.last()).toContainText(DRAFT_TITLE);
  const pinned = row(page, PINNED);
  const published = row(page, SECOND);
  const draft = row(page, DRAFT_TITLE);
  await expect(pinned.locator('[data-slot="blog-row-meta"]')).toHaveText(
    "Nov 12, 2026 · 6 min read",
  );
  await expect(published.locator('[data-slot="blog-row-meta"]')).toHaveText(
    "Oct 28, 2026 · 8 min read",
  );
  await expect(draft.locator('[data-slot="blog-row-meta"]')).toHaveText(
    "Edited 3 hours ago · 2 min read",
  );
  await expect(draft.locator('[data-slot="blog-row-excerpt"]')).toHaveText("No excerpt yet");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="blog-list-card"]'), lf.card, theme);
    await expectMatchesFigma(pinned, lf.rowPinned, theme);
    await expectMatchesFigma(published, lf.rowPublished, theme);
    await expectMatchesFigma(draft, lf.rowDraft, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-stack"]'), lf.stack, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-pinned"]'), lf.pinned, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-title"]'), lf.rowTitle, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-excerpt"]'), lf.excerpt, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-meta"]'), lf.meta, theme);
    await expectMatchesFigma(draft.locator('[data-slot="blog-row-excerpt"]'), lf.noExcerpt, theme);
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-status"]'), lf.status, theme);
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
    await expectMatchesFigma(pinned.locator('[data-slot="blog-row-edit"]'), lf.iconButton, theme);
    await expectMatchesFigma(
      pinned.locator('[data-slot="blog-row-menu-trigger"]'),
      lf.iconButton,
      theme,
    );
    await expectMatchesFigma(draft.locator('[data-slot="blog-row-continue"]'), lf.continue, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await page.mouse.move(0, 0);
  // Measured 43 off the corner bands: the 22px pencil-edit-02 and more-horizontal anti-alias on Figma's half pixels,
  // and the first row's top-left pixels sit under the card's radius-14 clip (the Figma row export is square).
  await expectScreenshotMatchesFigma(pinned, "blog-row-pinned", { iconBudget: 20 });
  // In the 92 and 91 rows Figma centres the 44px actions at y 23.5 (half a pixel; Chrome snaps to 24), so the
  // actions are masked there; their boxes, borders and radius are pinned by the strict layer above.
  await expectScreenshotMatchesFigma(published, "blog-row-published", {
    iconBudget: 20,
    maskElements: [published.locator('[data-slot="blog-row-actions"]')],
  });
  // The draft is the card's last row here, so its bottom corners sit under the card's radius-14 clip (measured 56;
  // Figma draws the footer below it, square). One more pixel at the status column's edge.
  await expectScreenshotMatchesFigma(draft, "blog-row-draft", {
    iconBudget: 20,
    extraBudget: 60,
    maskElements: [draft.locator('[data-slot="blog-row-actions"]')],
  });
  await context.close();
});

test("[BLG-032] the footer reads '+ 2 older posts · Load more' (strict 98:3310) and Load more adds the next posts", async ({
  browser,
}) => {
  await resetAdminBlog(db!, { extraPublished: 16 });
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  await expect(page.locator('[data-slot="blog-row"]')).toHaveCount(20);
  const footer = page.locator('[data-slot="blog-list-footer"]');
  await expect(footer).toHaveText("+ 2 older posts · Load more");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(footer, lf.footer, theme);
    await expectMatchesFigma(footer.getByRole("button"), lf.footerText, theme);
  }
  await footer.getByRole("button").click();
  await expect(page.locator('[data-slot="blog-row"]')).toHaveCount(22);
  await expect(footer).toHaveCount(0);
  await context.close();
});

test("[BLG-031] a scheduled row reads 'Scheduled for …' with the Scheduled badge (strict, OD-197)", async ({
  browser,
}) => {
  const id = fixture.ids.get(SECOND)!;
  await db!
    .update(blogPost)
    .set({
      status: "scheduled",
      scheduledAt: new Date("2027-01-12T09:00:00Z"),
      publishedAt: new Date("2027-01-12T09:00:00Z"),
    })
    .where(eq(blogPost.id, id));
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  const scheduled = row(page, SECOND);
  await expect(scheduled.locator('[data-slot="blog-row-meta"]')).toHaveText(
    "Scheduled for Jan 12, 2027 · 09:00 · 8 min read",
  );
  // Order: pinned, scheduled (soonest first), published, drafts (OD-197).
  await expect(page.locator('[data-slot="blog-row"]').nth(1)).toContainText(SECOND);
  await expect(page.getByRole("tab", { name: /Scheduled/ })).toContainText("1");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(scheduled, lf.rowPublished, theme);
    await expectMatchesFigma(
      scheduled.locator('[data-slot="status-badge"]'),
      statusBadgeFigma.scheduled,
      theme,
    );
  }
  await context.close();
});

test("[BLG-033] the row menu: items per state, Duplicate, Move to drafts, Discard draft and Delete (confirm, toast, focus return)", async ({
  browser,
}) => {
  const pinnedId = fixture.ids.get(PINNED)!;
  // A saved draft on the pinned post, so Discard draft is offered.
  const [pinnedRow] = await db!.select().from(blogPost).where(eq(blogPost.id, pinnedId));
  await db!
    .update(blogPost)
    .set({
      draft: {
        slug: pinnedRow!.slug,
        title: `${PINNED} (edited)`,
        excerpt: pinnedRow!.excerpt,
        body: pinnedRow!.body,
        coverKey: pinnedRow!.coverKey,
        coverVariants: pinnedRow!.coverVariants,
        coverAlt: pinnedRow!.coverAlt,
        tags: pinnedRow!.tags,
        pinned: true,
        showOnHomepage: true,
        metaTitle: "",
        metaDescription: "",
        ogImageKey: null,
        publishDate: null,
        wordCount: pinnedRow!.wordCount,
      },
      draftUpdatedAt: new Date(),
    })
    .where(eq(blogPost.id, pinnedId));
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  const edited = row(page, `${PINNED} (edited)`);
  await expect(edited.locator('[data-slot="blog-row-caption"]')).toHaveText("Unpublished changes");
  const trigger = edited.locator('[data-slot="blog-row-menu-trigger"]');
  await trigger.click();
  const menu = page.locator('[data-slot="blog-row-menu"]');
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Edit",
    "View on site",
    "Copy link",
    "Duplicate",
    "Move to drafts",
    "Discard draft",
    "Delete",
  ]);
  await page.keyboard.press("Escape");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await trigger.click();
    await expectMatchesFigma(menu, { ...dropdownMenuFigma.content, height: undefined }, theme);
    await page.keyboard.press("Escape");
  }
  await applyTheme(page, light);
  await ready(page);

  // Discard draft (OD-125): the confirm, then the published title again.
  await trigger.click();
  await menu.getByRole("menuitem", { name: "Discard draft" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Discard/ })
    .click();
  await expect(page.getByText("Draft discarded")).toBeVisible();
  await expect(row(page, PINNED)).toHaveCount(1);

  // Duplicate: a never-published copy.
  await row(page, SECOND).locator('[data-slot="blog-row-menu-trigger"]').click();
  await menu.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByText("Post duplicated")).toBeVisible();
  await expect(row(page, `${SECOND} (copy)`)).toBeVisible();
  await expect(
    row(page, `${SECOND} (copy)`).locator('[data-slot="blog-row-continue"]'),
  ).toBeVisible();

  // Move to drafts.
  await row(page, SECOND).locator('[data-slot="blog-row-menu-trigger"]').click();
  await menu.getByRole("menuitem", { name: "Move to drafts" }).click();
  await expect(page.getByText("Moved to drafts")).toBeVisible();
  await expect(row(page, SECOND).locator('[data-slot="status-badge"]')).toHaveText("Draft");

  // Delete: the destructive confirm, the toast and focus back on the page heading.
  const target = row(page, SECOND);
  await target.locator('[data-slot="blog-row-menu-trigger"]').click();
  await menu.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog").filter({ hasText: "Delete this post?" });
  await expect(confirm).toContainText(
    "It is removed from the site and the admin. This can't be undone.",
  );
  await expectMatchesFigma(
    confirm,
    { width: dialogFigma.content.width, radius: dialogFigma.content.radius },
    light,
  );
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Post deleted")).toBeVisible();
  await expect(row(page, SECOND)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Blog", level: 1 })).toBeFocused();
  await context.close();
});

test("[BLG-034] the first run, an empty tab and a search without a match (strict, the 101:4484 look)", async ({
  browser,
}) => {
  await resetAdminBlog(db!, { empty: true });
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  // Until hydration both layouts are in the page (one hidden by CSS, BLG-050): the visible one.
  const firstRun = page.locator('[data-slot="blog-first-run"]').filter({ visible: true });
  await expect(firstRun).toContainText("No posts yet");
  await expect(firstRun).toContainText(
    "Write your first post — a title, a short excerpt and a few paragraphs are enough to publish.",
  );
  await expect(firstRun.getByRole("link", { name: "Write a post" })).toHaveAttribute(
    "href",
    "/admin/blog/new",
  );
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      firstRun.locator('[data-slot="empty-state"]'),
      { ...emptyStateFigma.root, width: 520, height: undefined },
      theme,
    );
  }
  await resetAdminBlog(db!);
  await page.goto(`${prodOrigin}/admin/blog?tab=scheduled`);
  await expect(page.locator('[data-slot="blog-empty"]').filter({ visible: true })).toContainText(
    "No scheduled posts",
  );
  await page.goto(`${prodOrigin}/admin/blog?q=nothing-matches`);
  await expect(page.locator('[data-slot="blog-empty"]').filter({ visible: true })).toContainText(
    "No posts match “nothing-matches”",
  );
  await context.close();
});

test("[BLG-030] tabs and search live in the URL and filter the list", async ({ browser }) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  await page.getByRole("tab", { name: /Drafts/ }).click();
  await expect(page).toHaveURL(/\?tab=drafts/);
  await expect(page.locator('[data-slot="blog-row"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="blog-row"]')).toContainText(DRAFT_TITLE);
  await page.getByRole("tab", { name: /All/ }).click();
  await page.getByRole("searchbox", { name: "Search posts" }).fill("next.js");
  await expect(page).toHaveURL(/q=next\.js/);
  await expect(page.locator('[data-slot="blog-row"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="blog-row"]')).toContainText("Cutting initial page load");
  // The counts are totals: the search does not narrow them.
  await expect(page.getByRole("tab", { name: /All/ })).toContainText("6");
  // A reload keeps tab and search (server read of the URL).
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search posts" })).toHaveValue("next.js");
  await expect(page.locator('[data-slot="blog-row"]')).toHaveCount(1);
  await context.close();
});

test("[BLG-035] a post scheduled 1 minute ahead shows as Published with its date after its time", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  const id = fixture.ids.get(DRAFT_TITLE)!;
  // Make the draft publishable, then schedule it 65 s ahead through the admin API.
  const read = await context.request.get(`${prodOrigin}/api/admin/blog/${id}`);
  const { post } = (await read.json()) as {
    post: { version: number; editing: Record<string, unknown> };
  };
  const saved = await context.request.put(`${prodOrigin}/api/admin/blog/${id}/draft`, {
    headers: { origin: prodOrigin },
    data: { version: post.version, post: { ...post.editing, excerpt: "Soon on the site." } },
  });
  expect(saved.status()).toBe(200);
  const { post: draft } = (await saved.json()) as { post: { version: number } };
  const at = new Date(Date.now() + 65_000);
  const scheduled = await context.request.post(`${prodOrigin}/api/admin/blog/${id}/schedule`, {
    headers: { origin: prodOrigin },
    data: { version: draft.version, at: at.toISOString() },
  });
  expect(scheduled.status()).toBe(200);
  await page.reload();
  await expect(row(page, DRAFT_TITLE).locator('[data-slot="status-badge"]')).toHaveText(
    "Scheduled",
  );
  await expect
    .poll(
      async () => {
        await page.reload();
        return row(page, DRAFT_TITLE).locator('[data-slot="status-badge"]').textContent();
      },
      { timeout: 150_000, intervals: [10_000] },
    )
    .toBe("Published");
  await expect(row(page, DRAFT_TITLE).locator('[data-slot="blog-row-meta"]')).toContainText(
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(at),
  );
  await context.close();
});

test("[BLG-077] the Sections row reads '6 posts' and the sidebar counts 6 (Figma 91:1532, 89:983; strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/sections");
  // Figma 91:1178 draws Blog as row 07 (Testimonials, drawn last, is 09); the real default places Testimonials after
  // Projects (OD-229). Only this spec moves Testimonials last, so the row is numbered as drawn; restored afterwards.
  const before = await (await context.request.get(`${prodOrigin}/api/admin/sections`)).json();
  const original = before.sections as { type: string; visible: boolean }[];
  const moved = await context.request.put(`${prodOrigin}/api/admin/sections`, {
    headers: { origin: prodOrigin },
    data: {
      sections: [
        ...original.filter((s) => s.type !== "testimonials"),
        original.find((s) => s.type === "testimonials")!,
      ],
      version: before.version,
    },
  });
  expect(moved.ok(), `PUT sections: ${moved.status()}`).toBe(true);
  try {
    await page.reload();
    const sectionRow = page
      .locator('[data-slot="section-row"][data-section="blog"]')
      .filter({ visible: true });
    await expect(sectionRow).toContainText("6 posts");
    const nav = page
      .locator('[data-slot="admin-nav-item"]')
      .filter({ hasText: "Blog", visible: true });
    await expect(nav.locator('[data-slot="nav-count"]').last()).toHaveText(/^,?\s*6$/);
    for (const theme of themes.slice(0, 2)) {
      await applyTheme(page, theme);
      await expect(sectionRow).toBeVisible();
      await expectMatchesFigma(
        sectionRow.locator('[data-slot="section-row-body"]'),
        { ...sectionsFigma.row, border: undefined, height: 62 },
        theme,
      );
      await expectMatchesFigma(nav, { ...adminNavItemFigma.default, width: 231 }, theme);
    }
    await applyTheme(page, light);
    await expect(sectionRow).toBeVisible();
    await expect(sectionRow).toContainText("07");
    // Let's Talk follows Blog (integration), so the row has its bottom stroke; the baseline is the row cut above it
    // (manifest crop 718 x 62), which is the row body.
    await expectScreenshotMatchesFigma(
      sectionRow.locator('[data-slot="section-row-body"]'),
      "sections-row-blog",
      { iconBudget: 24 },
    );
    await expectScreenshotMatchesFigma(nav, "sidebar-nav-blog", { iconBudget: 16 });
  } finally {
    const now = await (await context.request.get(`${prodOrigin}/api/admin/sections`)).json();
    const restored = await context.request.put(`${prodOrigin}/api/admin/sections`, {
      headers: { origin: prodOrigin },
      data: { sections: original, version: now.version },
    });
    expect(restored.ok(), `restore the layout: ${restored.status()}`).toBe(true);
    await context.close();
  }
});

test("[BLG-085] the list, the row menu, the empty state and the delete dialog are axe clean in Light and Dark", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog");
  await ready(page);
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    // Menus and dialogs are portalled outside the landmarks: scoped as the other admin specs do.
    await row(page, PINNED).locator('[data-slot="blog-row-menu-trigger"]').click();
    await expect(page.getByRole("menu")).toBeVisible();
    expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual(
      [],
    );
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations,
    ).toEqual([]);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  }
  await resetAdminBlog(db!, { empty: true });
  await page.reload();
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await expect(
      page.locator('[data-slot="blog-first-run"]').filter({ visible: true }),
    ).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await context.close();
});

test("[BLG-030] at 1920 the list fills the content column without overflow", async ({
  browser,
}) => {
  const { context, page } = await openAdmin(browser, owner!, "/admin/blog", {
    width: 1920,
    height: 1080,
  });
  await ready(page);
  const header = await page.locator('[data-slot="blog-list-header"]').boundingBox();
  const card = await page.locator('[data-slot="blog-list-card"]').boundingBox();
  // The content area is 1920 - 256 sidebar - 2 x 40 padding wide.
  expect(Math.round(header!.width)).toBe(1920 - 256 - 80);
  expect(Math.round(card!.width)).toBe(1920 - 256 - 80);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await context.close();
});
