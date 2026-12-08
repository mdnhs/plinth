import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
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
import { mobileMessagesFigma as f } from "../../src/features/messages/components/admin/mobile-messages.figma";
import { replyMailto } from "../../src/features/messages/lib/mailto";
import { createDb, type Db } from "../../src/server/db/client";
import { contactSettings, messages, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { mobileTabBarFigma } from "../../src/shared/ui/admin/mobile-tab-bar/mobile-tab-bar.figma";
import { segmentedControlFigma } from "../../src/shared/ui/segmented-control/segmented-control.figma";
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_CONTACT_SETTINGS,
  ADMIN_MESSAGES,
  FIXTURE_TIME_ZONE,
  FROZEN_NOW,
  SENDER_A,
  SENDER_B,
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

const ip = () => `10.96.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only390 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
];
const light = themes[0]!;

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

/** Thirty more unread New messages, older than the fixture, so the New list scrolls. */
async function addManyNew() {
  await db!.insert(messages).values(
    Array.from({ length: 30 }, (_, i) => {
      const createdAt = new Date(Date.UTC(2026, 10, 20, 8, 0, 0) - i * 3_600_000);
      return {
        id: `00000000-0000-4000-8000-0000000e${String(i).padStart(4, "0")}`,
        name: `Mobile sender ${i + 1}`,
        email: `mobile.${i + 1}@example.com`,
        body: `Mobile note ${i + 1}`,
        source: "section" as const,
        status: "new" as const,
        createdAt,
        updatedAt: createdAt,
      };
    }),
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

async function openPage(browser: Browser, path: string, setup?: (page: Page) => Promise<void>) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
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

/** Figma draws Sample sender A open and still New and unread: the silent read write is answered unchanged. */
async function keepUnread(page: Page) {
  await page.route(`${prodOrigin}/api/admin/messages/*`, async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON() as { read?: boolean };
    if (body.read !== true || Object.keys(body).length !== 2) return route.fallback();
    try {
      const current = await page.request.get(route.request().url());
      await route.fulfill({ response: current });
    } catch {
      await route.abort().catch(() => {});
    }
  });
}

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "mobile-390") return;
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
  only390(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetInbox(db!);
});

const row = (page: Page, m: { id: string }) =>
  page.locator(`[data-slot="mobile-message-row"][data-id="${m.id}"]`);
const detail = (page: Page) => page.locator('[data-slot="mobile-message-detail"]');
const appBar = (page: Page) => page.locator('[data-slot="mobile-app-bar"]').first();
const tabBar = (page: Page) => page.locator('[data-slot="mobile-tab-bar"]');
const toastWith = (page: Page, title: string) =>
  page.locator('[data-slot="toast"]').filter({ hasText: title });

async function ready(page: Page) {
  await expect(page.locator('[data-slot="mobile-messages"]')).toBeVisible();
}

async function readRow(id: string) {
  const [r] = await db!.select().from(messages).where(eq(messages.id, id));
  return r!;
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
    return {
      doc: doc.scrollWidth - doc.clientWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
    };
  });
  expect(overflow).toEqual({ doc: 0, main: 0 });
}

/** One emulated finger (CDP `Input.dispatchTouchEvent`); emulation, not a real device. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }],
    });
  return {
    async swipe(from: { x: number; y: number }, to: { x: number; y: number }, steps = 12) {
      await send("touchStart", from.x, from.y);
      for (let i = 1; i <= steps; i++) {
        await send(
          "touchMove",
          from.x + ((to.x - from.x) * i) / steps,
          from.y + ((to.y - from.y) * i) / steps,
        );
        await page.waitForTimeout(16);
      }
      await send("touchEnd", 0, 0);
    },
  };
}

const scrollTop = (page: Page) =>
  page.evaluate(() => Math.round(document.querySelector("main")?.parentElement?.scrollTop ?? 0));

// ----- Figma -----

test("[MSG-065] the mobile list matches Figma 109:5175 and the tab bar Active=Inbox 107:4843 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  const list = page.locator('[data-slot="mobile-message-list"]');
  await expect(appBar(page)).toHaveAttribute("data-variant", "root");
  await expect(page.locator('[data-slot="mobile-messages-hint"]')).toHaveText(
    "Swipe left on a message to mark it done.",
  );
  await expect(page.getByRole("radio", { name: "New · 2" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("radio", { name: "Done · 5" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "All · 7" })).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="mobile-messages"]'), f.list, theme);
    await expectMatchesFigma(page.locator('[data-slot="mobile-messages-search"]'), f.search, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="mobile-messages-search"] input'),
      f.searchInput,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="segmented-control"]'),
      { ...segmentedControlFigma.track, width: 358 },
      theme,
    );
    await expectMatchesFigma(list, f.card, theme);
    // The row frame (with its bottom stroke) is the list item; the button inside holds the padding and gap.
    const item = (m: { id: string }) =>
      page.locator('[data-slot="mobile-message-item"]').filter({ has: row(page, m) });
    await expectMatchesFigma(item(SENDER_A), { width: 356, height: 100, radius: 0 }, theme);
    await expectMatchesFigma(item(SENDER_B), { width: 356, height: 121, radius: 0 }, theme);
    await expectMatchesFigma(
      row(page, SENDER_A),
      { padding: f.row.padding, gap: f.row.gap, radius: 0 },
      theme,
    );
    await expectMatchesFigma(row(page, SENDER_A).locator('[data-slot="avatar"]'), f.avatar, theme);
    await expectMatchesFigma(
      row(page, SENDER_A).locator('[data-slot="mobile-message-name"]'),
      f.nameUnread,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="mobile-messages-hint"]'), f.hint, theme);
    await expectMatchesFigma(tabBar(page), mobileTabBarFigma.root, theme);
    await expectMatchesFigma(
      tabBar(page).locator('[data-slot="mobile-tab-unread"]'),
      mobileTabBarFigma.unreadBadge,
      theme,
    );
  }
  await expect(tabBar(page).getByRole("link", { name: /Inbox/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await applyTheme(page, light);
  await ready(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="mobile-messages-search"]'),
    "messages-mobile-search",
    { iconBudget: 12 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="segmented-control"]'),
    "messages-mobile-filter",
  );
  await expectScreenshotMatchesFigma(list, "messages-mobile-list", {
    cornerCap: 28,
    extraBudget: 60,
  });
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="mobile-messages-hint"]'),
    "messages-mobile-hint",
    { iconBudget: 12 },
  );
  // The four 22px icons on Figma's half-pixel grid (iconBudget 28, as the admin-mobile-tab-bar baseline). The unread
  // badge's 2px ring around its 18px circle anti-aliases past the corner allowance of a 9px radius (measured 22 on one
  // band): the badge is masked here and pinned by the strict layer above (size, radius, ring, fill, text).
  await expectScreenshotMatchesFigma(tabBar(page), "messages-mobile-tab-bar", {
    iconBudget: 28,
    maskElements: [tabBar(page).locator('[data-slot="mobile-tab-unread"]')],
  });
  await context.close();
});

test("[MSG-066] the mobile detail matches Figma 109:5263: app bar, sender, meta, message, actions, composer (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    `/admin/messages?id=${SENDER_A.id}`,
    keepUnread,
  );
  const d = detail(page);
  await expect(d).toBeVisible();
  await expect(d).toHaveAccessibleName("Sample sender A");
  await expect(appBar(page)).toHaveAttribute("data-variant", "detail");
  await expect(appBar(page).locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Message");
  await expect(tabBar(page)).toHaveCount(0);
  await expect(d.locator('[data-slot="mobile-message-meta"]')).toContainText("Today, 10:24");
  await expect(page.getByRole("link", { name: "Open reply in mail app" })).toBeVisible();
  const composer = page.locator('[data-slot="mobile-composer"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(d).toBeVisible();
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-sender"]'), f.sender, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="mobile-message-sender"] [data-slot="avatar"]'),
      f.senderAvatar,
      theme,
    );
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-name"]'), f.senderName, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-email"]'), f.senderEmail, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-meta"]'), f.meta, theme);
    await expectMatchesFigma(
      d.locator('[data-slot="mobile-message-meta"] > *').first(),
      { ...f.chip, width: undefined },
      theme,
    );
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-card"]'), f.message, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-body"]'), f.messageText, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-actions"]'), f.actions, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-status"]'), f.action, theme);
    await expectMatchesFigma(d.locator('[data-slot="mobile-message-mail"]'), f.action, theme);
    await expectMatchesFigma(composer, f.composer, theme);
    await expectMatchesFigma(
      composer.locator('[data-slot="mobile-quick-reply"]').first(),
      { ...f.quickReply, width: undefined },
      theme,
    );
    await expectMatchesFigma(
      composer.locator('[data-slot="mobile-composer-field"]'),
      f.field,
      theme,
    );
    await expectMatchesFigma(composer.locator('[data-slot="mobile-composer-send"]'), f.send, theme);
  }
  await applyTheme(page, light);
  await expect(d).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete message" })).toBeEnabled();
  // The 109:5264 instance overrides the Detail row's right padding to 12 (its component 107:4768, which the shared bar
  // follows, has 6): the trailing Delete sits 6px further right in Chrome. That button is masked; its size and look are
  // the shared bar's (design-system admin-mobile-bars spec), and the strict layer pins the bar.
  await expectScreenshotMatchesFigma(appBar(page), "messages-mobile-app-bar", {
    iconBudget: 20,
    maskElements: [page.getByRole("button", { name: "Delete message" })],
  });
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="mobile-message-sender"]'),
    "messages-mobile-sender",
    // As the desktop header: the name and email widths move the New badge and the copy icon by under a pixel
    // (measured 59 beyond the icon budget).
    { iconBudget: 12, extraBudget: 60 },
  );
  // Meta 109:5295 has no pixel layer: each pill-shaped chip follows its label's fractional width, so the right corner
  // bands of the three 26px pills move (measured 20 to 35 per band against a cap of 26 at r 13). The chip box (height,
  // padding, radius, border, fill, text) is pinned by the strict layer above.
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="mobile-message-card"]'),
    "messages-mobile-message",
    { cornerCap: 28 },
  );
  await expectScreenshotMatchesFigma(
    d.locator('[data-slot="mobile-message-actions"]'),
    "messages-mobile-actions",
    // Each icon is centred with its label in the 175px box: the label's fractional width puts the 18px icon on a
    // half pixel (measured 37 beyond the icon budget).
    { iconBudget: 16, cornerCap: 28, extraBudget: 40 },
  );
  // The export is clipped by the device frame's 28px bottom corners (the frame, not the composer, is rounded): two
  // 30px squares at the bottom corners are masked.
  const corners = await composer.evaluate((el) => {
    for (const side of ["left", "right"]) {
      const mask = document.createElement("div");
      mask.dataset.testMask = "corner";
      Object.assign(mask.style, {
        position: "absolute",
        bottom: "0",
        [side]: "0",
        width: "30px",
        height: "30px",
        pointerEvents: "none",
      });
      el.appendChild(mask);
    }
    return true;
  });
  expect(corners).toBe(true);
  await expectScreenshotMatchesFigma(composer, "messages-mobile-composer", {
    iconBudget: 16,
    extraBudget: 60,
    maskElements: [
      page.locator('[data-test-mask="corner"]').first(),
      page.locator('[data-test-mask="corner"]').last(),
    ],
  });
  await context.close();
});

// ----- Journeys -----

test("[MSG-065] swipe left past 30% marks done; a short swipe snaps back; a vertical swipe scrolls; a swipe never opens the row", async ({
  browser,
}) => {
  await addManyNew();
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  const touch = await finger(page);
  const box = async (m: { id: string }) => (await row(page, m).boundingBox())!;

  // A short swipe (20% of the 358 row) snaps back and changes nothing.
  let b = await box(SENDER_B);
  await touch.swipe({ x: b.x + 300, y: b.y + 40 }, { x: b.x + 300 - 70, y: b.y + 40 });
  await expect(row(page, SENDER_B)).toBeVisible();
  await expect.poll(async () => (await row(page, SENDER_B).boundingBox())!.x).toBe(b.x);
  expect((await readRow(SENDER_B.id)).status).toBe("new");
  await expect(page).not.toHaveURL(/id=/);

  // A vertical swipe scrolls the list and marks nothing.
  const before = await scrollTop(page);
  b = await box(SENDER_B);
  await touch.swipe({ x: b.x + 180, y: 700 }, { x: b.x + 170, y: 300 });
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(before);
  expect((await readRow(SENDER_B.id)).status).toBe("new");
  await page.evaluate(() => document.querySelector("main")?.parentElement?.scrollTo({ top: 0 }));

  // Past 30% (60% here): done, the row leaves New, and the detail does not open.
  b = await box(SENDER_B);
  await touch.swipe({ x: b.x + 320, y: b.y + 40 }, { x: b.x + 320 - 215, y: b.y + 40 });
  await expect(row(page, SENDER_B)).toHaveCount(0);
  await expect.poll(async () => (await readRow(SENDER_B.id)).status).toBe("done");
  await expect(page).not.toHaveURL(/id=/);
  await expect(page.getByRole("radio", { name: "Done · 6" })).toBeVisible();
  await context.close();
});

test("[MSG-066] a row opens the detail on ?id; Back returns to the list at the same scroll position", async ({
  browser,
}) => {
  await addManyNew();
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  const target = row(page, { id: "00000000-0000-4000-8000-0000000e0020" });
  await target.scrollIntoViewIfNeeded();
  const before = await scrollTop(page);
  expect(before).toBeGreaterThan(200);
  await target.click();
  await expect(detail(page)).toHaveAccessibleName("Mobile sender 21");
  await expect(page).toHaveURL(/id=00000000-0000-4000-8000-0000000e0020/);
  await expect(page.locator('[data-slot="mobile-messages"]')).toBeHidden();
  await page.getByRole("button", { name: "Back" }).click();
  await ready(page);
  await expect(page).not.toHaveURL(/id=/);
  await expect.poll(() => scrollTop(page)).toBe(before);
  await expect(tabBar(page)).toBeVisible();
  await context.close();
});

test("[MSG-066] the focused composer stays above the on-screen keyboard; Send and Open in mail are the reply link", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  const d = detail(page);
  await expect(d).toBeVisible();
  const field = page.getByRole("textbox", { name: "Reply to Sample sender A" });
  await page.getByRole("button", { name: "Thanks, will reply soon" }).click();
  await expect(field).toHaveValue("Thanks, will reply soon");
  const [site] = await db!.select({ title: siteSettings.title }).from(siteSettings);
  const expected = replyMailto({
    to: SENDER_A.email,
    subject: `Re: your message on ${site!.title}`,
    body: "Thanks, will reply soon",
  });
  await expect(page.getByRole("link", { name: "Open reply in mail app" })).toHaveAttribute(
    "href",
    expected,
  );
  await expect(d.getByRole("link", { name: "Open in mail" })).toHaveAttribute("href", expected);
  await field.focus();
  // A keyboard that resizes the page (Android with resizes-content), emulated by shrinking the page's own viewport;
  // the overlaying keyboard (the default on iOS Safari and Chrome Android) is the next test.
  await page.setViewportSize({ width: 390, height: 480 });
  await expect(field).toBeFocused();
  const box = (await field.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(480);
  const send = (await page.getByRole("link", { name: "Open reply in mail app" }).boundingBox())!;
  expect(send.y + send.height).toBeLessThanOrEqual(480);
  await context.close();
});

test("[MSG-066] an overlaying keyboard (fake visualViewport, innerHeight unchanged): the composer follows it and the focused field stays visible", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    `/admin/messages?id=${SENDER_A.id}`,
    async (p) => {
      // iOS Safari / Chrome Android default: the keyboard overlays the page; only the visual viewport shrinks. The page
      // gets a controllable stand-in (the EDU-051 pattern).
      await p.addInitScript(() => {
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
    },
  );
  await expect(detail(page)).toBeVisible();
  const composer = page.locator('[data-slot="mobile-composer"]');
  const field = page.getByRole("textbox", { name: "Reply to Sample sender A" });
  await field.focus();
  const setViewport = (patch: Record<string, number>) =>
    page.evaluate((next) => {
      const vv = (window as unknown as { __vv: EventTarget & Record<string, number> }).__vv;
      Object.assign(vv, next);
      vv.dispatchEvent(new Event("resize"));
    }, patch);
  // The keyboard opens over the page: 300px of it; the layout viewport (innerHeight) stays 844.
  await setViewport({ height: 544 });
  await expect(composer).toHaveAttribute("data-keyboard", "open");
  await expect
    .poll(async () => {
      const box = (await composer.boundingBox())!;
      return Math.round(box.y + box.height);
    })
    .toBe(544);
  await expect(field).toBeFocused();
  const fieldBox = (await field.boundingBox())!;
  expect(fieldBox.y + fieldBox.height).toBeLessThanOrEqual(544);
  // A pinch zoom moves nothing; closing the keyboard docks it back.
  await setViewport({ height: 400, scale: 1.6 });
  await expect
    .poll(async () =>
      Math.round((await composer.boundingBox())!.y + (await composer.boundingBox())!.height),
    )
    .toBe(544);
  await setViewport({ height: 844, scale: 1 });
  await expect(composer).not.toHaveAttribute("data-keyboard", "open");
  await expect
    .poll(async () =>
      Math.round((await composer.boundingBox())!.y + (await composer.boundingBox())!.height),
    )
    .toBe(844);
  await context.close();
});

test("[MSG-065] on the All tab a swiped New row is marked done and slides back into place", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages?tab=all");
  await ready(page);
  const touch = await finger(page);
  const b = (await row(page, SENDER_A).boundingBox())!;
  await touch.swipe({ x: b.x + 320, y: b.y + 40 }, { x: b.x + 320 - 215, y: b.y + 40 });
  await expect.poll(async () => (await readRow(SENDER_A.id)).status).toBe("done");
  await expect(row(page, SENDER_A)).toBeVisible();
  await expect.poll(async () => (await row(page, SENDER_A).boundingBox())!.x).toBe(b.x);
  await context.close();
});

test("[MSG-065] a swipe whose write fails snaps the row back and the message stays New", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await page.route(`${prodOrigin}/api/admin/messages/*`, (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "internal", message: "Something went wrong" } }),
        })
      : route.fallback(),
  );
  const touch = await finger(page);
  const b = (await row(page, SENDER_B).boundingBox())!;
  await touch.swipe({ x: b.x + 320, y: b.y + 40 }, { x: b.x + 320 - 215, y: b.y + 40 });
  await expect(toastWith(page, "Couldn't save changes")).toBeVisible();
  await expect.poll(async () => (await row(page, SENDER_B).boundingBox())!.x).toBe(b.x);
  expect((await readRow(SENDER_B.id)).status).toBe("new");
  await context.close();
});

test("[MSG-066] Mark as done in the mobile detail returns to the list (design call), with the focus on the next row", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await row(page, SENDER_A).click();
  await expect(detail(page)).toBeVisible();
  await detail(page).getByRole("button", { name: "Mark as done" }).click();
  await ready(page);
  await expect(detail(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/id=/);
  await expect(row(page, SENDER_A)).toHaveCount(0);
  await expect(row(page, SENDER_B)).toBeFocused();
  expect((await readRow(SENDER_A.id)).status).toBe("done");
  await context.close();
});

test("[MSG-096] the focus returns at 390: Cancel to the app bar's Delete, Back to the opened row, a delete to the next row", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await row(page, SENDER_A).click();
  await expect(detail(page)).toBeVisible();
  const remove = page.getByRole("button", { name: "Delete message" });
  await remove.click();
  const sheet = page.getByRole("alertdialog", { name: "Delete this message?" });
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toBeHidden();
  await expect(remove).toBeFocused();
  await page.getByRole("button", { name: "Back" }).click();
  await ready(page);
  await expect(row(page, SENDER_A)).toBeFocused();
  // A delete returns to the list (design call) with the focus on the row after the deleted one.
  await row(page, SENDER_A).click();
  await expect(detail(page)).toBeVisible();
  await page.getByRole("button", { name: "Delete message" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete message" }).click();
  await ready(page);
  await expect(page).not.toHaveURL(/id=/);
  await expect(row(page, SENDER_B)).toBeFocused();
  await context.close();
});

test("[MSG-066] the trailing Delete asks in a bottom sheet; the Undo toast sits above the tab bar and restores", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await expect(detail(page)).toBeVisible();
  await page.getByRole("button", { name: "Delete message" }).click();
  const sheet = page.getByRole("alertdialog", { name: "Delete this message?" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText(
    "The message from Sample sender A will be permanently removed.",
  );
  await expectTarget44(sheet.getByRole("button", { name: "Delete message" }), "sheet delete");
  await expectTarget44(sheet.getByRole("button", { name: "Cancel" }), "sheet cancel");
  await sheet.getByRole("button", { name: "Delete message" }).click();
  const deleted = toastWith(page, "Message deleted");
  await expect(deleted).toBeVisible();
  await deleted.hover();
  await expect(tabBar(page)).toBeVisible();
  const toastBox = (await deleted.boundingBox())!;
  const barBox = (await tabBar(page).boundingBox())!;
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(barBox.y);
  expect((await readRow(SENDER_A.id)).deletedAt).not.toBeNull();
  await deleted.getByRole("button", { name: "Undo" }).click();
  await expect(toastWith(page, "Message restored")).toBeVisible();
  await expect(row(page, SENDER_A)).toBeVisible();
  expect((await readRow(SENDER_A.id)).deletedAt).toBeNull();
  await context.close();
});

test("[MSG-066] the topic chip opens the topic picker sheet; a choice saves", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/messages?id=${SENDER_A.id}`);
  await expect(detail(page)).toBeVisible();
  await detail(page)
    .getByRole("button", { name: /^Topic: Job/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Topic" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Speaking" }).click();
  await expect(sheet).toBeHidden();
  await expect(detail(page).getByRole("button", { name: /^Topic: Speaking/ })).toBeVisible();
  await expect.poll(async () => (await readRow(SENDER_A.id)).topic).toBe("Speaking");
  await context.close();
});

test("[MSG-067] 44px targets, no horizontal overflow with a 254-character email and a long unbroken name, and the empty state card", async ({
  browser,
}) => {
  const longEmail = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(57)}.com`;
  expect(longEmail).toHaveLength(254);
  await db!
    .update(messages)
    .set({ email: longEmail, name: "X".repeat(80) })
    .where(eq(messages.id, SENDER_A.id));
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  await expectNoHorizontalOverflow(page);
  await expectTarget44(row(page, SENDER_A), "row");
  await expectTarget44(page.getByRole("radio", { name: "Done · 5" }), "filter");
  await row(page, SENDER_A).click();
  await expect(detail(page)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectTarget44(page.getByRole("button", { name: "Back" }), "Back");
  await expectTarget44(page.getByRole("button", { name: "Delete message" }), "Delete");
  await expectTarget44(page.getByRole("button", { name: "Copy email address" }), "copy");
  await expectTarget44(detail(page).getByRole("button", { name: /^Topic:/ }), "topic chip");
  await expectTarget44(detail(page).getByRole("button", { name: "Mark as done" }), "Mark as done");
  await expectTarget44(page.getByRole("link", { name: "Open reply in mail app" }), "Send");
  await expectTarget44(
    page.getByRole("button", { name: "Thanks, will reply soon" }),
    "quick reply",
  );
  await context.close();

  await resetInbox(db!, []);
  const empty = await openPage(browser, "/admin/messages");
  const card = empty.page.locator('[data-slot="mobile-messages-empty"]');
  await expect(card).toContainText("No messages yet");
  for (const theme of themes) {
    await applyTheme(empty.page, theme);
    await expect(card).toBeVisible();
    await expectMatchesFigma(card, f.card, theme);
  }
  await empty.context.close();
});

test("[MSG-059] the tab bar Inbox badge shows the unread count and drops after reading", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  await ready(page);
  const inbox = tabBar(page).getByRole("link", { name: /Inbox/ });
  await expect(inbox).toHaveAccessibleName(/^Inbox\s?, 2 unread$/);
  await row(page, SENDER_A).click();
  await expect(detail(page)).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(tabBar(page).getByRole("link", { name: /Inbox/ })).toHaveAccessibleName(
    /^Inbox\s?, 1 unread$/,
  );
  await context.close();
});

test("[MSG-096] axe: the mobile list (with messages and empty), the detail, the sheets and the settings cards, Light and Dark", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/messages");
  const axe = (include?: string) => {
    const builder = new AxeBuilder({ page });
    return (include ? builder.include(include) : builder).analyze();
  };
  for (const theme of themes) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/messages`);
    await ready(page);
    expect((await axe()).violations).toEqual([]);
    await row(page, SENDER_A).click();
    await expect(detail(page)).toBeVisible();
    expect((await axe()).violations).toEqual([]);
    await detail(page)
      .getByRole("button", { name: /^Topic:/ })
      .click();
    await expect(page.getByRole("dialog", { name: "Topic" })).toBeVisible();
    expect((await axe('[role="dialog"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Delete message" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect((await axe('[role="alertdialog"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
    // The settings cards at 390 (MSG-096).
    await page.goto(`${prodOrigin}/admin/settings#contact`);
    await expect(page.locator('[data-slot="settings-card"][data-section="contact"]')).toBeVisible();
    for (const id of ["contact", "contact-page"]) {
      expect((await axe(`[data-slot="settings-card"][data-section="${id}"]`)).violations).toEqual(
        [],
      );
    }
  }
  await context.close();
  // The empty inbox at 390.
  await resetInbox(db!, []);
  const empty = await openPage(browser, "/admin/messages");
  for (const theme of themes) {
    await applyTheme(empty.page, theme);
    await expect(empty.page.locator('[data-slot="mobile-messages-empty"]')).toBeVisible();
    expect((await new AxeBuilder({ page: empty.page }).analyze()).violations).toEqual([]);
  }
  await empty.context.close();
});
