import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { and, eq, isNull } from "drizzle-orm";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { messagesAdminFigma as f } from "../../src/features/messages/components/admin/messages-admin.figma";
import { replyMailto } from "../../src/features/messages/lib/mailto";
import { sectionsFigma } from "../../src/features/sections/components/sections.figma";
import { overviewFigma } from "../../src/features/admin-shell/components/overview.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { contactSettings, messages, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";
import { emptyStateFigma } from "../../src/shared/ui/empty-state/empty-state.figma";
import { searchFieldFigma } from "../../src/shared/ui/search-field/search-field.figma";
import { tabFigma } from "../../src/shared/ui/tab/tab.figma";
import { toastFigma } from "../../src/shared/ui/toast/toast.figma";
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_CONTACT_SETTINGS,
  ADMIN_MESSAGES,
  FIXTURE_TIME_ZONE,
  FROZEN_NOW,
  SENDER_A,
  SENDER_B,
  SENDER_C,
  SENDER_D,
  type FixtureMessage,
} from "../fixtures/messages/admin";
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

const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

/** The fixture written straight to the test branch (seed, sample, then the drawn inbox and settings). */
async function resetInbox(target: Db, list: FixtureMessage[] = ADMIN_MESSAGES) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(messages);
  await target
    .insert(contactSettings)
    .values({ id: 1, ...ADMIN_CONTACT_SETTINGS })
    .onConflictDoUpdate({
      target: contactSettings.id,
      set: { ...ADMIN_CONTACT_SETTINGS, formEnabled: true, spamProtection: true },
    });
  await target
    .update(siteSettings)
    .set({ contactEmail: ADMIN_CONTACT_EMAIL })
    .where(eq(siteSettings.id, 1));
  if (list.length === 0) return;
  await target.insert(messages).values(
    list.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      body: m.body,
      source: m.source,
      topic: m.topic,
      status: m.status,
      readAt: m.unread ? null : new Date(m.createdAt.getTime() + 3_600_000),
      doneAt: m.status === "done" ? new Date(m.createdAt.getTime() + 7_200_000) : null,
      createdAt: m.createdAt,
      updatedAt: m.createdAt,
    })),
  );
}

async function signIn(context: BrowserContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
}

/** A signed-in 1440 page with the browser clock frozen at the fixture's "now" (UTC). */
async function openPage(browser: Browser, path: string, setup?: (page: Page) => Promise<void>) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: FIXTURE_TIME_ZONE,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: prodOrigin });
  await signIn(context);
  const page = await context.newPage();
  await page.clock.setFixedTime(FROZEN_NOW);
  await setup?.(page);
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

/**
 * Keeps the opened message unread for the drawn frames (Figma draws Sample sender A selected and unread): the
 * page's `read: true` PATCH is answered with the unchanged message instead of reaching the database.
 */
async function keepUnread(page: Page) {
  await page.route(`${prodOrigin}/api/admin/messages/*`, async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON() as { read?: boolean };
    if (body.read !== true || Object.keys(body).length !== 2) return route.fallback();
    try {
      const current = await page.request.get(route.request().url());
      await route.fulfill({ response: current });
    } catch {
      // The page reloaded or closed while the stub ran (a theme switch): nothing left to answer.
      await route.abort().catch(() => {});
    }
  });
}

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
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
    await db.delete(messages).catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  only1440(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetInbox(db!);
});

/**
 * A tab's name as Chrome computes it from "New" + the hidden "," + the count pill "2 messages" (MSG-096): Chrome may
 * put a space between the separate boxes ("New , 2 messages").
 */
const tabNamed = (label: string, count: number) =>
  new RegExp(`^${label}\\s?,\\s?${count} ${count === 1 ? "message" : "messages"}$`);
const row = (page: Page, m: FixtureMessage) =>
  page.locator(`[data-slot="message-row"][data-id="${m.id}"]`);
const detail = (page: Page) => page.locator('[data-slot="message-detail"]');
const sidebarMessages = (page: Page) =>
  page
    .locator('[data-slot="admin-nav-item"]')
    .filter({ hasText: "Messages", visible: true })
    .first();
const badge = (page: Page) => sidebarMessages(page).locator('[data-slot="nav-unread"]');
const toastWith = (page: Page, title: string) =>
  page.locator('[data-slot="toast"]').filter({ hasText: title });

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
}

async function readRow(id: string) {
  const [r] = await db!.select().from(messages).where(eq(messages.id, id));
  return r!;
}

/** A write from a "second tab" (the admin API), so the open page holds a stale version. */
async function fromSecondTab(context: BrowserContext, id: string, data: unknown) {
  const res = await context.request.patch(`${prodOrigin}/api/admin/messages/${id}`, {
    headers: { origin: prodOrigin },
    data,
  });
  expect(res.status(), await res.text()).toBe(200);
}

/** A mask over the right `width` px of `locator` (the drawn "Send reply" area this slice replaces, OD-244). */
async function rightMask(page: Page, locator: Locator, width: number): Promise<Locator> {
  await locator.evaluate((el, w) => {
    (el as HTMLElement).style.position = "relative";
    const mask = document.createElement("div");
    mask.dataset.testMask = "right";
    Object.assign(mask.style, {
      position: "absolute",
      top: "0",
      right: "0",
      bottom: "0",
      width: `${w}px`,
      pointerEvents: "none",
    });
    el.appendChild(mask);
  }, width);
  return page.locator('[data-test-mask="right"]');
}

// ----- Figma -----

test("[MSG-050] the page header and toolbar match Figma 95:2319 / 95:2324 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    `/admin/messages?tab=all&id=${SENDER_A.id}`,
    keepUnread,
  );
  await ready(page);
  const header = page.locator('[data-slot="messages-header"]');
  const toolbar = page.locator('[data-slot="messages-toolbar"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="messages-page"]'), f.content, theme);
    await expectMatchesFigma(header, f.header, theme);
    await expectMatchesFigma(header.locator("h1"), f.title, theme);
    await expectMatchesFigma(header.locator("p"), f.description, theme);
    await expectMatchesFigma(page.locator('[data-slot="messages-mark-all"]'), f.markAll, theme);
    await expectMatchesFigma(toolbar, f.toolbar, theme);
    await expectMatchesFigma(toolbar.getByRole("tablist"), f.tabs, theme);
    await expectMatchesFigma(
      toolbar.getByRole("tab", { name: tabNamed("All", 7) }),
      // Text widths are fractional in Chrome (the drawn tabs are 58 / 64 / 46): the box is checked without them.
      { ...tabFigma.active, width: undefined },
      theme,
    );
    await expectMatchesFigma(
      toolbar.getByRole("tab", { name: tabNamed("New", 2) }),
      { ...tabFigma.default, width: undefined },
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="messages-search"]'), f.searchWrap, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="messages-search"] [role="search"]'),
      searchFieldFigma.field,
      theme,
    );
  }
  await expect(header.locator("p")).toHaveText("Sent from the Let’s Talk form on your site.");
  await expect(page.locator('[data-slot="admin-topbar"]')).toContainText("Messages");
  await applyTheme(page, light);
  await ready(page);
  // The drawn description promises an email copy (OD-244: nothing is emailed), so it is longer than ours: masked.
  await expectScreenshotMatchesFigma(header, "messages-header", {
    iconBudget: 16,
    maskElements: [header.locator("p")],
  });
  // Chrome's fractional tab label widths move the count pills and the 2px underline by under a pixel (measured
  // 11 beyond the icon budget).
  await expectScreenshotMatchesFigma(toolbar, "messages-toolbar", {
    iconBudget: 16,
    extraBudget: 16,
  });
  await context.close();
});

test("[MSG-051] the four drawn rows match Figma 95:2346 / 95:2358 / 95:2369 / 95:2379 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    `/admin/messages?tab=all&id=${SENDER_A.id}`,
    keepUnread,
  );
  await ready(page);
  await expect(row(page, SENDER_A).locator('[data-slot="message-row-time"]')).toHaveText("10:24");
  await expect(row(page, SENDER_B).locator('[data-slot="message-row-time"]')).toHaveText(
    "Yesterday",
  );
  await expect(row(page, SENDER_C).locator('[data-slot="message-row-time"]')).toHaveText("Mon");
  await expect(row(page, SENDER_D).locator('[data-slot="message-row-time"]')).toHaveText("Nov 14");
  // Read from the row's own text (Chrome may space the separate boxes): "<Name>, unread, 10:24: <first line>" and the
  // topic.
  await expect(row(page, SENDER_A)).toHaveAccessibleName(
    /^Sample sender A\s?, unread,\s?10:24\s?:\s?A frontend role at your team\s?Job$/,
  );
  await expect(row(page, SENDER_A).getByRole("img", { includeHidden: true })).toHaveText("SA");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="messages-inbox"]'), f.inbox, theme);
    await expectMatchesFigma(page.locator('[data-slot="message-list"]'), f.listPane, theme);
    for (const [m, look] of [
      [SENDER_A, f.rowSelected],
      [SENDER_B, f.rowUnread],
      [SENDER_C, f.rowRead],
      [SENDER_D, f.rowRead],
    ] as const) {
      const r = row(page, m);
      const unread = m.unread;
      await expectMatchesFigma(r, look, theme);
      await expectMatchesFigma(r.locator('[data-slot="avatar"]'), f.rowAvatar, theme);
      await expectMatchesFigma(r.locator('[data-slot="message-row-stack"]'), f.rowStack, theme);
      await expectMatchesFigma(
        r.locator('[data-slot="message-row-top"]'),
        unread ? f.rowTopUnread : f.rowTopRead,
        theme,
      );
      await expectMatchesFigma(
        r.locator('[data-slot="message-row-name"]'),
        unread ? f.nameUnread : f.nameRead,
        theme,
      );
      await expectMatchesFigma(
        r.locator('[data-slot="message-row-time"]'),
        unread ? f.timeUnread : f.timeRead,
        theme,
      );
      await expectMatchesFigma(
        r.locator('[data-slot="message-row-line"]'),
        unread ? f.lineUnread : f.lineRead,
        theme,
      );
      await expectMatchesFigma(r.locator('[data-slot="message-row-tag"] > span'), f.tag, theme);
      if (unread)
        await expectMatchesFigma(r.locator('[data-slot="message-row-dot"]'), f.dot, theme);
    }
    await expectMatchesFigma(
      row(page, SENDER_A).locator('[data-slot="message-row-bar"]'),
      f.selectedBar,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  // Row A is the inbox card's first row: the card's 14px top-left corner clips it in both images, but the export shows
  // the canvas grey outside the arc and Chrome the page background (measured 27 beyond the base budget).
  // Each Tag's right stroke follows Chrome's fractional label width (Freelance measured 27 beyond the base budget).
  const TAG_EDGE = 30;
  await expectScreenshotMatchesFigma(row(page, SENDER_A), "messages-row-a", {
    extraBudget: 30 + TAG_EDGE,
  });
  await expectScreenshotMatchesFigma(row(page, SENDER_B), "messages-row-b", {
    extraBudget: TAG_EDGE,
  });
  await expectScreenshotMatchesFigma(row(page, SENDER_C), "messages-row-c", {
    extraBudget: TAG_EDGE,
  });
  await expectScreenshotMatchesFigma(row(page, SENDER_D), "messages-row-d", {
    extraBudget: TAG_EDGE,
  });
  await context.close();
});

test("[MSG-052] the detail header, meta, message card and composer match Figma 95:2390 / 95:2422 / 95:2435 / 95:2438 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    `/admin/messages?tab=all&id=${SENDER_A.id}`,
    keepUnread,
  );
  await ready(page);
  const d = detail(page);
  await expect(d).toHaveAccessibleName("Sample sender A");
  await expect(d.locator('[data-slot="message-meta"]')).toContainText("Today, 10:24");
  await expect(d.locator('[data-slot="message-meta"]')).toContainText("Let’s Talk form");
  await expect(d.locator('[data-slot="message-meta"]')).not.toContainText("Completed");
  await expect(d.getByRole("combobox", { name: "Topic" })).toHaveValue("Job");
  await expect(d.locator('[data-slot="reply-composer-to"]')).toContainText(
    `From ${ADMIN_CONTACT_EMAIL}`,
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(d, f.detailPane, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="message-detail-header"]'),
      f.detailHeader,
      theme,
    );
    await expectMatchesFigma(
      d.locator('[data-slot="message-detail-header"] [data-slot="avatar"]'),
      f.detailAvatar,
      theme,
    );
    await expectMatchesFigma(d.locator('[data-slot="message-detail-who"]'), f.who, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-detail-name"]'), f.detailName, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="message-detail-email"] > span'),
      f.detailEmail,
      theme,
    );
    await expectMatchesFigma(d.locator('[data-slot="message-copy-email"]'), f.copyIcon, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-status-action"]'), f.markDone, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-delete"]'), f.deleteButton, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-detail-body"]'), f.body, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-meta"]'), f.meta, theme);
    const meta = d.locator('[data-slot="message-meta-item"]').first();
    await expectMatchesFigma(meta.locator("span").first(), f.metaKey, theme);
    await expectMatchesFigma(meta.locator("span").nth(1), f.metaValue, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-card"]'), f.messageCard, theme);
    await expectMatchesFigma(d.locator('[data-slot="message-body"]'), f.messageText, theme);
    await expectMatchesFigma(d.locator('[data-slot="reply-composer"]'), f.composer, theme);
    await expectMatchesFigma(d.locator('[data-slot="reply-composer-to"]'), f.composerTo, theme);
    await expectMatchesFigma(d.locator('[data-slot="reply-composer-text"]'), f.composerText, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="reply-composer-footer"]'),
      f.composerFooter,
      theme,
    );
    await expectMatchesFigma(d.locator('[data-slot="quick-reply"]').first(), f.quickReply, theme);
    await expectMatchesFigma(d.locator('[data-slot="reply-open-mail"]'), f.openInMail, theme);
    await expectMatchesFigma(d.locator('[data-slot="reply-composer-hint"]'), f.hint, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="message-detail-header"]'),
    "messages-detail-header",
    {
      iconBudget: 20,
      // The name (162.9 against 162) and the email set in Chrome's fractional widths move the New badge and the copy
      // icon by under a pixel (measured 47 beyond the icon budget).
      extraBudget: 50,
    },
  );
  await expectScreenshotMatchesFigma(d.locator('[data-slot="message-card"]'), "messages-message");
  // The drawn Ghost "Open in mail app" and Primary "Send reply" (285 px at the footer's right) are replaced by the one
  // Primary "Open in mail app" (OD-244): that strip is masked; the strict layer pins the button.
  const composer = d.locator('[data-slot="reply-composer"]');
  const mask = await rightMask(page, d.locator('[data-slot="reply-composer-footer"]'), 297);
  await expectScreenshotMatchesFigma(composer, "messages-composer", { maskElements: [mask] });
  await context.close();
});

test("[MSG-052] strict only: a done message shows Move to New and no badge, no topic reads 'No topic', nothing selected, a 2000-character Bengali body wraps", async ({
  browser,
}) => {
  const bengali = "আমি একটি দীর্ঘ বার্তা লিখছি। ".repeat(80).slice(0, 2000);
  await db!
    .update(messages)
    .set({ topic: null, body: bengali })
    .where(eq(messages.id, SENDER_C.id));
  const { context, page } = await openPage(browser, `/admin/messages?tab=done&id=${SENDER_C.id}`);
  await ready(page);
  const d = detail(page);
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expect(d.locator('[data-slot="status-badge"]')).toHaveCount(0);
    await expect(d.getByRole("button", { name: "Move to New" })).toBeVisible();
    await expectMatchesFigma(
      d.locator('[data-slot="message-status-action"]'),
      { ...f.markDone, width: undefined },
      theme,
    );
    await expect(d.getByRole("combobox", { name: "Topic" })).toHaveValue("");
    await expect(d.getByRole("combobox", { name: "Topic" }).locator("option:checked")).toHaveText(
      "No topic",
    );
    await expectMatchesFigma(
      d.locator('[data-slot="message-meta-item"]').nth(2).locator("span").nth(1),
      f.metaValue,
      theme,
    );
    await expect(row(page, SENDER_C).locator('[data-slot="message-row-tag"]')).toHaveCount(0);
    const card = d.locator('[data-slot="message-card"]');
    await expectMatchesFigma(card, { ...f.messageCard, height: undefined }, theme);
    const box = (await card.boundingBox())!;
    expect(box.width).toBe(674);
    const overflow = await d
      .locator('[data-slot="message-body"]')
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBe(0);
  }
  await page.goto(`${prodOrigin}/admin/messages?tab=done`);
  await ready(page);
  const none = page.locator('[data-slot="message-detail-none"]');
  await expect(none).toHaveText("Select a message to read it.");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(none.locator("p"), f.nothingSelected, theme);
    await expectMatchesFigma(none, { width: 722, height: 638, radius: 0 }, theme);
  }
  await context.close();
});

test("[MSG-056] the delete dialog and the Deleted toast match Figma 100:4871 / 100:5173 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?tab=all&id=${SENDER_A.id}`);
  await ready(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await detail(page).getByRole("button", { name: "Delete message" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete this message?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "The message from Sample sender A will be permanently removed.",
    );
    await expect(dialog).not.toContainText("This can’t be undone.");
    await dialog.focus();
    const { width, padding, gap, radius, border, background, shadow } = dialogFigma.content;
    await expectMatchesFigma(
      dialog,
      { width, padding, gap, radius, border, background, shadow, height: 184 },
      theme,
    );
    await expectMatchesFigma(dialog.locator('[data-slot="dialog-icon"]'), dialogFigma.icon, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="dialog-overlay"]'),
      { radius: 0, background: "overlay" },
      theme,
    );
    await expectMatchesFigma(
      dialog.getByRole("button", { name: "Cancel" }),
      dialogFigma.cancel,
      theme,
    );
    const c = dialogFigma.confirm;
    await expectMatchesFigma(
      dialog.getByRole("button", { name: "Delete message" }),
      {
        height: c.height,
        padding: c.padding,
        radius: c.radius,
        background: c.background,
        color: c.color,
        font: c.font,
      },
      theme,
    );
    // Figma's Shadow/lg bleed darkens the canvas at the four corners (about twice Chrome's, as the Toast note in
    // docs/testing.md records), so the box, radius, border and shadow are the strict layer's (above) and the pixels
    // compared are the header: the icon circle and the text boxes. The body's second line is shorter (OD-248 drops
    // "This can’t be undone."): masked.
    if (theme === light)
      await expectScreenshotMatchesFigma(dialog, "messages-dialog", {
        // The 20px delete-02 on destructive-muted: measured 22 (8 + 16 = 24).
        iconBudget: 16,
        maskOutside: dialog.locator('[data-slot="dialog-header"]'),
        maskElements: [dialog.locator('[data-slot="dialog-description"]')],
      });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  }
  // The Deleted toast in each theme (each theme deletes the freshly reset Sample sender A).
  for (const theme of themes) {
    await resetInbox(db!);
    await page.goto(`${prodOrigin}/admin/messages?tab=all&id=${SENDER_A.id}`);
    await applyTheme(page, theme);
    await ready(page);
    await detail(page).getByRole("button", { name: "Delete message" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete message" }).click();
    const deleted = toastWith(page, "Message deleted");
    await expect(deleted).toContainText("From Sample sender A.");
    await deleted.hover();
    await expectMatchesFigma(deleted, { ...toastFigma.root, height: 65 }, theme);
    await expectMatchesFigma(
      deleted.locator('[data-slot="toast-icon"]'),
      toastFigma.success,
      theme,
    );
    // Figma's Shadow/md bleed darkens the canvas at the corners (measured up to 27 per corner band, cap 28 at r 14);
    // the checkmark-circle-02 and the Close measured 56 (8 + 2 x 25 = 58).
    if (theme === light)
      await expectScreenshotMatchesFigma(deleted, "messages-toast", {
        iconBudget: 25,
        cornerCap: 28,
      });
  }
  await context.close();
});

test("[MSG-058] the empty inbox matches Figma 101:4471 (strict Light/Dark/violet, visual Light); an empty tab says 'Nothing in New.' (strict)", async ({
  browser,
}) => {
  await resetInbox(db!, []);
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  const empty = page.locator('[data-slot="messages-empty"] [data-slot="empty-state"]');
  await expect(empty).toContainText("No messages yet");
  await expect(page.locator('[data-slot="messages-inbox"]')).toHaveCount(0);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(empty, emptyStateFigma.root, theme);
    await expectMatchesFigma(
      empty.locator('[data-slot="empty-state-icon"]'),
      emptyStateFigma.iconWrap,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  // Figma places the 169px action at x 175.5: its 1px outline anti-aliases over two columns on each side (and the
  // 40px height), where Chrome draws one; plus the inbox and copy-01 icons.
  await expectScreenshotMatchesFigma(empty, "messages-empty", { iconBudget: 12, extraBudget: 80 });
  await context.close();

  await resetInbox(db!, [SENDER_C, SENDER_D]);
  const second = await openPage(browser, "/admin/messages");
  await ready(second.page);
  const list = second.page.locator('[data-slot="message-list-empty"]');
  await expect(list).toHaveText("Nothing in New.");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(second.page, theme);
    await ready(second.page);
    await expectMatchesFigma(
      list.locator("p"),
      { font: "body-small", color: "muted-foreground", radius: 0 },
      theme,
    );
  }
  await second.page.getByRole("tab", { name: tabNamed("Done", 2) }).click();
  await expect(row(second.page, SENDER_C)).toBeVisible();
  await second.context.close();
});

test("[MSG-087] the Sections row and the live-order block of Let's Talk match Figma 91:1563 / 121:7065 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/sections");
  // The fixture writes the settings straight to the table: one save through the API refreshes the cached reads.
  const current = await context.request.get(`${prodOrigin}/api/admin/contact-settings`);
  const { settings } = (await current.json()) as { settings: { version: number } };
  await context.request.put(`${prodOrigin}/api/admin/contact-settings`, {
    headers: { origin: prodOrigin },
    data: { settings: { topics: ADMIN_CONTACT_SETTINGS.topics }, version: settings.version },
  });
  // Figma 91:1178 draws Let's Talk as row 08 with Testimonials (09) below it; the real default places Testimonials
  // after Projects (OD-229). Only this spec moves Testimonials after Let's Talk, so the row is numbered and stroked as
  // drawn; the layout is put back afterwards.
  const before = await (await context.request.get(`${prodOrigin}/api/admin/sections`)).json();
  type Entry = { type: string; visible: boolean };
  const original = before.sections as Entry[];
  const drawn = [
    ...original.filter((s) => s.type !== "testimonials"),
    original.find((s) => s.type === "testimonials")!,
  ];
  const moved = await context.request.put(`${prodOrigin}/api/admin/sections`, {
    headers: { origin: prodOrigin },
    data: { sections: drawn, version: before.version },
  });
  expect(moved.ok(), `PUT sections: ${moved.status()}`).toBe(true);
  try {
    await page.reload();
    const r = page
      .locator('[data-slot="section-row"][data-section="contact"]')
      .filter({ visible: true });
    await expect(r).toContainText("Let's Talk");
    await expect(r).toContainText("Email, 3-step form, socials");
    const block = page.locator('[data-slot="preview-row"][data-section="contact"]');
    for (const theme of themes) {
      await applyTheme(page, theme);
      await expect(r).toBeVisible();
      await expectMatchesFigma(
        r.locator('[data-slot="section-row-body"]'),
        { ...sectionsFigma.row, border: undefined, height: 62 },
        theme,
      );
      // Row 08 with Testimonials below: the whole row is the drawn 718 x 63 with its bottom stroke.
      await expect(r).toContainText("08");
      await expectMatchesFigma(r, { width: 718, height: 63, radius: 0 }, theme);
      await expect(r).toHaveCSS("border-bottom-width", "1px");
      await expectMatchesFigma(block, sectionsFigma.previewBlock, theme);
    }
    await applyTheme(page, light);
    await expect(r).toBeVisible();
    // The baseline is the row cut above its stroke (manifest crop 718 x 62): the row body is that box.
    await expectScreenshotMatchesFigma(
      r.locator('[data-slot="section-row-body"]'),
      "sections-row-contact",
      {
        iconBudget: 24,
      },
    );
    await expectScreenshotMatchesFigma(block, "sections-preview-contact");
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

test("[MSG-085] the Overview attention row and activity event of Messages match Figma 90:1188 / 90:1273 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin");
  const attention = page
    .locator('[data-slot="overview-attention-row"]')
    .filter({ hasText: "2 unread messages", visible: true });
  await expect(attention).toContainText("Sample sender A · A frontend role at your team");
  // First in the card (priority), so its action is the Primary "Reply" with the shell's arrow.
  await expect(
    page.locator('[data-slot="overview-attention-row"]').filter({ visible: true }).first(),
  ).toContainText("2 unread messages");
  await expect(attention.getByRole("link", { name: "Reply" })).toHaveAttribute(
    "href",
    `/admin/messages?id=${SENDER_A.id}`,
  );
  const event = page
    .locator('[data-slot="overview-event"]')
    .filter({ hasText: "Sample sender A sent a message via Let’s Talk", visible: true });
  await expect(event).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(attention).toBeVisible();
    await expectMatchesFigma(attention, { ...overviewFigma.attentionRow, height: 67 }, theme);
    await expectMatchesFigma(
      attention.locator('[data-slot="overview-attention-icon"]'),
      overviewFigma.attentionIcon,
      theme,
    );
  }
  await applyTheme(page, light);
  await expect(attention).toBeVisible();
  await expectScreenshotMatchesFigma(attention, "overview-attention-messages", { iconBudget: 20 });
  // The small inbox glyph: measured 18 (8 + 12 = 20).
  await expectScreenshotMatchesFigma(event, "overview-event-messages", { iconBudget: 12 });
  await context.close();
});

test("[MSG-059] the sidebar Messages item with the unread badge matches Figma 89:1000 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/sections");
  const nav = sidebarMessages(page);
  await expect(nav).toHaveAccessibleName(/^Messages\s?, 2 unread$/);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(nav).toBeVisible();
    await expectMatchesFigma(nav, { ...adminNavItemFigma.default, width: 231 }, theme);
    await expectMatchesFigma(badge(page), adminNavItemFigma.unread, theme);
  }
  await applyTheme(page, light);
  await expect(nav).toBeVisible();
  await expectScreenshotMatchesFigma(nav, "sidebar-nav-messages", { iconBudget: 16 });
  await context.close();
});

// ----- Journeys -----

test("[MSG-050] the tabs carry the whole inbox's counts; New is the default; a tab shows its messages", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await expect(page.getByRole("tab", { name: tabNamed("New", 2) })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tab", { name: tabNamed("Done", 5) })).toBeVisible();
  await expect(page.getByRole("tab", { name: tabNamed("All", 7) })).toBeVisible();
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(2);
  await page.getByRole("tab", { name: tabNamed("Done", 5) }).click();
  await expect(page).toHaveURL(/tab=done/);
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(5);
  await page.getByRole("tab", { name: tabNamed("All", 7) }).click();
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeEnabled();
  await context.close();
});

/** Fifty more read Done messages, older than the fixture, so All holds 57 (two pages of 50). */
async function addManyMessages() {
  await db!.insert(messages).values(
    Array.from({ length: 50 }, (_, i) => {
      const createdAt = new Date(Date.UTC(2026, 9, 1, 8, 0, 0) - i * 3_600_000);
      return {
        id: `00000000-0000-4000-8000-0000000f${String(i).padStart(4, "0")}`,
        name: `Bulk sender ${i + 1}`,
        email: `bulk.${i + 1}@example.com`,
        body: `Bulk note ${i + 1}`,
        source: "section" as const,
        status: "done" as const,
        readAt: createdAt,
        doneAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      };
    }),
  );
}

test("[MSG-051] ↑/↓ move between the rows and Enter opens one", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/messages?tab=all");
  await ready(page);
  await row(page, SENDER_A).focus();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, SENDER_B)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, SENDER_C)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(row(page, SENDER_B)).toBeFocused();
  // The first row has nothing above it: the focus stays.
  await row(page, SENDER_A).focus();
  await page.keyboard.press("ArrowUp");
  await expect(row(page, SENDER_A)).toBeFocused();
  await row(page, SENDER_C).focus();
  await page.keyboard.press("Enter");
  await expect(detail(page)).toHaveAccessibleName("Sample sender C");
  await context.close();
});

test("[MSG-051] past 50 rows the next page loads when the list end scrolls into view", async ({
  browser,
}) => {
  await addManyMessages();
  const { context, page } = await openPage(browser, "/admin/messages?tab=all");
  await ready(page);
  const rows = page.locator('[data-slot="message-row"]');
  await expect(rows).toHaveCount(50);
  await expect(page.getByRole("button", { name: "Load more" })).toBeVisible();
  await page
    .locator('[data-slot="message-list"]')
    .evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(rows).toHaveCount(57);
  await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
  const ids = await rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-id")));
  expect(new Set(ids).size).toBe(57);
  await context.close();
});

test("[MSG-051] the Load more button loads the next page without the scroll observer (keyboard, reduced motion)", async ({
  browser,
}) => {
  await addManyMessages();
  const { context, page } = await openPage(browser, "/admin/messages?tab=all", async (p) => {
    // No observer: only the button can load the next page.
    await p.addInitScript(() => {
      // @ts-expect-error removing the browser API on purpose
      delete window.IntersectionObserver;
    });
  });
  await ready(page);
  const rows = page.locator('[data-slot="message-row"]');
  await expect(rows).toHaveCount(50);
  const more = page.getByRole("button", { name: "Load more" });
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(57);
  await expect(more).toHaveCount(0);
  await context.close();
});

test("[MSG-057] search filters by name, email, topic and body with a literal %, keeps the tab counts, and offers Clear search", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages?tab=all");
  await ready(page);
  const search = page.getByRole("searchbox", { name: "Search messages" });
  await search.fill("100%");
  await expect(page).toHaveURL(/q=100%25/);
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="message-row"]')).toContainText("Budget is 100% flexible");
  await expect(page.getByRole("tab", { name: tabNamed("All", 7) })).toBeVisible();
  await search.fill("freelance");
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(1);
  await search.fill("sender.d@");
  await expect(row(page, SENDER_D)).toBeVisible();
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(1);
  await search.fill("nothing like this");
  await expect(page.locator('[data-slot="message-list-empty"]')).toContainText(
    "No messages match “nothing like this”.",
  );
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(page.locator('[data-slot="message-row"]')).toHaveCount(7);
  await context.close();
});

test("[MSG-053] opening an unread message marks it read once and the badge drops; Mark all as read clears the rest", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await expect(badge(page)).toContainText("2");
  const patches: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "PATCH") patches.push(r.postData() ?? "");
  });
  await row(page, SENDER_B).click();
  await expect(detail(page)).toHaveAccessibleName("Sample sender B");
  await expect(row(page, SENDER_B)).toHaveAttribute("data-state", "read");
  await expect(badge(page)).toContainText("1");
  expect((await readRow(SENDER_B.id)).readAt).not.toBeNull();
  expect(patches.filter((p) => p.includes('"read":true'))).toHaveLength(1);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(toastWith(page, "All messages marked as read")).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  expect((await readRow(SENDER_A.id)).readAt).not.toBeNull();
  // A done message keeps its read state when moved back to New.
  await page.getByRole("tab", { name: /^Done/ }).click();
  await row(page, SENDER_C).click();
  await detail(page).getByRole("button", { name: "Move to New" }).click();
  await expect(row(page, SENDER_C)).toHaveCount(0);
  const c = await readRow(SENDER_C.id);
  expect(c.status).toBe("new");
  expect(c.readAt).not.toBeNull();
  await context.close();
});

test("[MSG-054] Mark as done on New removes the row and selects and focuses the next; Move to New on Done does the reverse", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  await expect(detail(page)).toHaveAccessibleName("Sample sender A");
  await detail(page).getByRole("button", { name: "Mark as done" }).click();
  await expect(row(page, SENDER_A)).toHaveCount(0);
  await expect(detail(page)).toHaveAccessibleName("Sample sender B");
  await expect(page).toHaveURL(new RegExp(`id=${SENDER_B.id}`));
  await expect(row(page, SENDER_B)).toBeFocused();
  await expect(page.getByRole("tab", { name: tabNamed("New", 1) })).toBeVisible();
  await expect(page.getByRole("tab", { name: tabNamed("Done", 6) })).toBeVisible();
  expect((await readRow(SENDER_A.id)).status).toBe("done");
  await page.getByRole("tab", { name: /^Done/ }).click();
  await row(page, SENDER_A).click();
  await detail(page).getByRole("button", { name: "Move to New" }).click();
  await expect(row(page, SENDER_A)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: tabNamed("New", 2) })).toBeVisible();
  expect((await readRow(SENDER_A.id)).status).toBe("new");
  await context.close();
});

test("[MSG-054] a write from a stale second tab answers 409: the message is read again and the toast says it changed", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?tab=all&id=${SENDER_C.id}`);
  await ready(page);
  await expect(detail(page)).toHaveAccessibleName("Sample sender C");
  const { version } = await readRow(SENDER_C.id);
  await fromSecondTab(context, SENDER_C.id, { topic: "Job", version });
  await detail(page).getByRole("button", { name: "Move to New" }).click();
  await expect(toastWith(page, "This message changed in another tab.")).toBeVisible();
  await expect(detail(page).getByRole("combobox", { name: "Topic" })).toHaveValue("Job");
  expect((await readRow(SENDER_C.id)).status).toBe("done");
  await detail(page).getByRole("button", { name: "Move to New" }).click();
  await expect(detail(page).getByRole("button", { name: "Mark as done" })).toBeVisible();
  expect((await readRow(SENDER_C.id)).status).toBe("new");
  await context.close();
});

test("[MSG-052] the topic select saves on change with the version; No topic clears it; the email copies with a toast", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  const topic = detail(page).getByRole("combobox", { name: "Topic" });
  await topic.selectOption("Speaking");
  await expect(row(page, SENDER_A).locator('[data-slot="message-row-tag"]')).toHaveText("Speaking");
  await expect.poll(async () => (await readRow(SENDER_A.id)).topic).toBe("Speaking");
  await topic.selectOption({ label: "No topic" });
  await expect.poll(async () => (await readRow(SENDER_A.id)).topic).toBeNull();
  await expect(row(page, SENDER_A).locator('[data-slot="message-row-tag"]')).toHaveCount(0);
  await detail(page).getByRole("button", { name: "Copy email address" }).click();
  await expect(toastWith(page, "Email copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SENDER_A.email);
  await context.close();
});

test("[MSG-055] the reply link equals replyMailto; a quick reply goes in at the caret; ⌘/Ctrl+Enter opens it; no Send reply", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  const d = detail(page);
  await expect(d.getByRole("button", { name: "Send reply" })).toHaveCount(0);
  await expect(d.locator('[data-slot="reply-composer-hint"]')).toHaveText(
    "Replies open in your mail app. Mark the message done when you have answered.",
  );
  const text = d.getByRole("textbox", { name: "Reply to Sample sender A" });
  await text.fill("Hello & thanks?\nSee you");
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(6, 6));
  await d.getByRole("button", { name: "Thanks, will reply soon" }).click();
  await expect(text).toHaveValue("Hello Thanks, will reply soon& thanks?\nSee you");
  const [site] = await db!.select({ title: siteSettings.title }).from(siteSettings);
  const link = d.getByRole("link", { name: "Open in mail app" });
  await expect(link).toHaveAttribute(
    "href",
    replyMailto({
      to: SENDER_A.email,
      subject: `Re: your message on ${site!.title}`,
      body: "Hello Thanks, will reply soon& thanks?\nSee you",
    }),
  );
  // ⌘/Ctrl+Enter clicks the same link (captured here instead of opening a mail app).
  await page.evaluate(() => {
    document.addEventListener(
      "click",
      (event) => {
        const a = (event.target as HTMLElement).closest("a");
        if (a?.href.startsWith("mailto:")) {
          event.preventDefault();
          (window as unknown as { __mailto: string }).__mailto = a.href;
        }
      },
      true,
    );
  });
  await text.press("ControlOrMeta+Enter");
  expect(await page.evaluate(() => (window as unknown as { __mailto?: string }).__mailto)).toBe(
    await link.getAttribute("href"),
  );
  // The draft stays with the message while the page is open, and never in storage.
  await row(page, SENDER_B).click();
  await expect(d).toHaveAccessibleName("Sample sender B");
  await row(page, SENDER_A).click();
  await expect(detail(page).getByRole("textbox", { name: "Reply to Sample sender A" })).toHaveValue(
    "Hello Thanks, will reply soon& thanks?\nSee you",
  );
  // The shell keeps its own keys in storage; none of them holds the reply text.
  const stored = await page.evaluate(() =>
    [localStorage, sessionStorage].flatMap((store) =>
      Object.keys(store).map((key) => `${key}=${store.getItem(key)}`),
    ),
  );
  expect(stored.some((entry) => entry.includes("will reply soon"))).toBe(false);
  await context.close();
});

test("[MSG-056] delete removes the row and selects the next; Undo restores it in place with 'Message restored'", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?tab=all&id=${SENDER_B.id}`);
  await ready(page);
  await detail(page).getByRole("button", { name: "Delete message" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete message" }).click();
  await expect(row(page, SENDER_B)).toHaveCount(0);
  await expect(detail(page)).toHaveAccessibleName("Sample sender C");
  await expect(page.getByRole("tab", { name: tabNamed("All", 6) })).toBeVisible();
  expect((await readRow(SENDER_B.id)).deletedAt).not.toBeNull();
  const deleted = toastWith(page, "Message deleted");
  await expect(deleted).toContainText("From Sample sender B.");
  await deleted.getByRole("button", { name: "Undo" }).click();
  await expect(toastWith(page, "Message restored")).toBeVisible();
  await expect(row(page, SENDER_B)).toBeVisible();
  const ids = await page
    .locator('[data-slot="message-row"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-id")));
  expect(ids.slice(0, 3)).toEqual([SENDER_A.id, SENDER_B.id, SENDER_C.id]);
  await expect(page.getByRole("tab", { name: tabNamed("All", 7) })).toBeVisible();
  const [restored] = await db!
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.id, SENDER_B.id), isNull(messages.deletedAt)));
  expect(restored).toBeTruthy();
  await context.close();
});

test("[MSG-056] Cancel closes the dialog and returns the focus to the delete button; nothing is deleted", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  const remove = detail(page).getByRole("button", { name: "Delete message" });
  await remove.click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this message?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  expect((await readRow(SENDER_A.id)).deletedAt).toBeNull();
  await context.close();
});

test("[MSG-056] an Undo after the 10-minute window toasts 'This message can no longer be restored.'", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  await detail(page).getByRole("button", { name: "Delete message" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete message" }).click();
  const deleted = toastWith(page, "Message deleted");
  await deleted.hover();
  await db!
    .update(messages)
    .set({ deletedAt: new Date(Date.now() - 11 * 60_000) })
    .where(eq(messages.id, SENDER_A.id));
  await deleted.getByRole("button", { name: "Undo" }).click();
  await expect(toastWith(page, "This message can no longer be restored.")).toBeVisible();
  await expect(row(page, SENDER_A)).toHaveCount(0);
  await context.close();
});

test("[MSG-058] with no message the empty state's Copy portfolio link copies the site URL and toasts 'Link copied'", async ({
  browser,
}) => {
  await resetInbox(db!, []);
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await page.getByRole("button", { name: "Copy portfolio link" }).click();
  await expect(toastWith(page, "Link copied")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(copied).protocol).toMatch(/^https?:$/);
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  await context.close();
});

test("[MSG-050] tab, search and selection live in the URL: a reload restores them and Back steps through the selections", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await page.getByRole("tab", { name: /^All/ }).click();
  await row(page, SENDER_C).click();
  await expect(page).toHaveURL(new RegExp(`tab=all.*id=${SENDER_C.id}|id=${SENDER_C.id}.*tab=all`));
  await row(page, SENDER_D).click();
  await expect(detail(page)).toHaveAccessibleName("Sample sender D");
  await page.getByRole("searchbox", { name: "Search messages" }).fill("Sample sender");
  await expect(page).toHaveURL(/q=Sample/);
  await page.reload();
  await expect(detail(page)).toHaveAccessibleName("Sample sender D");
  await expect(page.getByRole("searchbox", { name: "Search messages" })).toHaveValue(
    "Sample sender",
  );
  await expect(page.getByRole("tab", { name: /^All/ })).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(detail(page)).toHaveAccessibleName("Sample sender C");
  await context.close();
});

test("[MSG-058] offline: the banner shows and every write is disabled", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/messages?tab=all&id=${SENDER_C.id}`);
  await ready(page);
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.locator('[data-slot="offline-banner"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  await expect(detail(page).getByRole("button", { name: "Move to New" })).toBeDisabled();
  await expect(detail(page).getByRole("button", { name: "Delete message" })).toBeDisabled();
  await expect(detail(page).getByRole("combobox", { name: "Topic" })).toBeDisabled();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(detail(page).getByRole("button", { name: "Delete message" })).toBeEnabled();
  await context.close();
});

test("[MSG-059] the badge shows the unread count, drops after reading and is absent at zero", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await ready(page);
  await expect(badge(page)).toContainText("1");
  await row(page, SENDER_B).click();
  await expect(badge(page)).toHaveCount(0);
  await expect(sidebarMessages(page)).toHaveAccessibleName("Messages");
  await context.close();
});

test("[MSG-096] axe: the inbox (selected and empty) and the delete dialog, Light and Dark; regions, tabs and buttons are named", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?tab=all&id=${SENDER_A.id}`);
  const axe = (include?: string) => {
    const builder = new AxeBuilder({ page });
    return (include ? builder.include(include) : builder).analyze();
  };
  await ready(page);
  await expect(page.getByRole("region", { name: "Messages" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sample sender A" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Message status" })).toBeVisible();
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    expect((await axe()).violations).toEqual([]);
    await detail(page).getByRole("button", { name: "Delete message" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect((await axe('[data-slot="dialog-content"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
  }
  await context.close();
  await resetInbox(db!, []);
  const empty = await openPage(browser, "/admin/messages");
  await ready(empty.page);
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(empty.page, theme);
    await ready(empty.page);
    expect((await new AxeBuilder({ page: empty.page }).analyze()).violations).toEqual([]);
  }
  await empty.context.close();
});
