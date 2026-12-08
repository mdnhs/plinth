import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  mobileTestimonialsDeleteFigma as df,
  mobileTestimonialsListFigma as lf,
  mobileTestimonialsSheetFigma as sf,
  testimonialsContentRowFigma as cf,
  testimonialsSiteRowAt as at,
  testimonialsSiteRowFigma as rf,
} from "../../src/features/testimonials/components/admin/mobile-testimonials.figma";
import { emptyStateFigma } from "../../src/shared/ui/empty-state/empty-state.figma";
import { createDb, type Db } from "../../src/server/db/client";
import {
  homepageLayout,
  siteSettings,
  testimonials,
  testimonialsOrder,
  user,
} from "../../src/server/db/schema";
import { HOMEPAGE_LAYOUT_DEFAULTS, seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { ADMIN_TESTIMONIALS, type FixtureTestimonial } from "../fixtures/testimonials/admin";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin Testimonials at 390x844 with touch (TST-050, TST-051, TST-052 Content row, TST-076 mobile Site row, TST-085
// at 390), production server on the Neon test branch. Figma: the mobile Site row `109:5460` is drawn (strict Light and
// Dark); the cards, the hint, the empty state, the bottom-sheet editor, the delete confirm as a bottom sheet and the
// Content row are undrawn (OD-232) and are strict against the nearest looks (values and node ids in
// `mobile-testimonials.figma.ts`). The admin fixture is the drawn three cards (OD-238).
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
const ids: string[] = [];

const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes = [light, dark];

async function setStorage(target: Db, configured: boolean) {
  await target
    .update(siteSettings)
    .set(
      configured
        ? {
            storageAccountId: "e2e-account",
            storageBucket: "e2e-bucket",
            storageAccessKeyId: "e2e-key",
            storagePublicBaseUrl: "https://e2e-media.example.test",
          }
        : {
            storageAccountId: null,
            storageBucket: null,
            storageAccessKeyId: null,
            storagePublicBaseUrl: null,
          },
    )
    .where(eq(siteSettings.id, 1));
}

async function resetTestimonials(target: Db, rows: FixtureTestimonial[] = ADMIN_TESTIMONIALS) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(testimonials);
  await target.delete(testimonialsOrder);
  ids.length = 0;
  for (const [position, row] of rows.entries()) {
    const [inserted] = await target
      .insert(testimonials)
      .values({ ...structuredClone(row), position })
      .returning({ id: testimonials.id });
    ids.push(inserted!.id);
  }
  await setStorage(target, true);
}

async function resetLayout(target: Db, sections = HOMEPAGE_LAYOUT_DEFAULTS) {
  await target
    .insert(homepageLayout)
    .values({ id: 1, sections: sections.map((s) => ({ ...s })), version: 1 })
    .onConflictDoUpdate({
      target: homepageLayout.id,
      set: { sections: sections.map((s) => ({ ...s })) },
    });
}

async function signIn(request: APIRequestContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
}

async function openPage(browser: Browser, path: string) {
  // The mobile-390 project's device: 390x844 with touch (as playwright.config.ts).
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await signIn(context.request);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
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

test.afterAll(async ({ playwright }) => {
  if (db && owner) {
    // Delete through the API so the cached public read (tag `testimonials`) is revalidated.
    const request = await playwright.request.newContext();
    await signIn(request);
    const list = await request.get(`${prodOrigin}/api/admin/testimonials`).catch(() => null);
    const items = list?.ok()
      ? ((await list.json()).items as { id: string; version: number }[])
      : [];
    for (const item of items) {
      await request
        .delete(`${prodOrigin}/api/admin/testimonials/${item.id}`, {
          headers: { origin: prodOrigin },
          data: { version: item.version },
        })
        .catch(() => {});
    }
    await request.dispose();
  }
  if (db) {
    await db.delete(testimonials).catch(() => {});
    await db.delete(testimonialsOrder).catch(() => {});
    await setStorage(db, false).catch(() => {});
    await resetLayout(db).catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  onlyMobile(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetTestimonials(db!);
});

const cards = (page: Page) => page.getByTestId("testimonials-mobile-card");
const sheet = (page: Page) => page.locator('[data-slot="testimonial-sheet"]');
const bar = (page: Page) => sheet(page).locator('[data-slot="mobile-action-bar"]');
const field = (page: Page, slot: string) =>
  sheet(page).locator(`[data-slot="testimonial-field-${slot}"]`);
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
const deleteDialog = (page: Page) => page.getByRole("dialog", { name: "Delete this testimonial?" });
/** The drawn names: two "Teammate name" and one "Client name" (OD-238). */
const TEAMMATE = "Teammate name";
const CLIENT = "Client name";

/** The page has hydrated: the mobile cards are on screen. */
async function ready(page: Page) {
  await expect(cards(page).first()).toBeVisible();
  await expect(page.locator('[data-slot="mobile-app-bar"]')).toBeVisible();
}

async function openCard(page: Page, index: number) {
  await cards(page).nth(index).locator('[data-slot="testimonials-mobile-card-edit"]').click();
  await expect(sheet(page)).toBeVisible();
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
    const body = document.querySelector('[data-slot="testimonial-sheet-body"]');
    return {
      doc: doc.scrollWidth - doc.clientWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
      sheet: body ? body.scrollWidth - body.clientWidth : 0,
    };
  });
  expect(overflow).toEqual({ doc: 0, main: 0, sheet: 0 });
}

/** One emulated finger (CDP `Input.dispatchTouchEvent`, as Playwright's `tap`); emulation, not a real device. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }],
    });
  return {
    down: (x: number, y: number) => send("touchStart", x, y),
    async move(from: { x: number; y: number }, to: { x: number; y: number }, steps = 12) {
      for (let i = 1; i <= steps; i++) {
        await send(
          "touchMove",
          from.x + ((to.x - from.x) * i) / steps,
          from.y + ((to.y - from.y) * i) / steps,
        );
        await page.waitForTimeout(16);
      }
    },
    up: () => send("touchEnd", 0, 0),
  };
}

async function scrollTop(page: Page) {
  return page.evaluate(() => {
    const scroller = document.querySelector("main")?.parentElement;
    return Math.round(window.scrollY + (scroller?.scrollTop ?? 0));
  });
}

async function axeClean(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations, label).toEqual([]);
}

/** The rows were written straight to the database: an unchanged reorder revalidates the cached counts. */
async function revalidateCounts(page: Page) {
  const request = page.context().request;
  const list = (await (await request.get(`${prodOrigin}/api/admin/testimonials`)).json()) as {
    items: { id: string }[];
    orderVersion: number;
  };
  await request.put(`${prodOrigin}/api/admin/testimonials/order`, {
    headers: { origin: prodOrigin },
    data: { ids: list.items.map((i) => i.id), version: list.orderVersion },
  });
}

test("[TST-050] the mobile list: app bar, cards with avatar tints and the hint (strict Light/Dark, OD-232)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const appBar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(appBar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Testimonials");
  await expect(appBar.getByRole("link", { name: "Add testimonial" })).toHaveAttribute(
    "href",
    "/admin/testimonials?edit=new",
  );
  await expect(appBar.getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/content",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  const first = cards(page).first();
  await expect(first.locator('[data-slot="testimonials-mobile-card-edit"]')).toHaveText(TEAMMATE);
  await expect(first.locator('[data-slot="testimonials-mobile-card-line"]')).toHaveText(
    "Engineering Lead · Halcyon",
  );
  await expect(first).toContainText("Published");
  const avatars = page.locator('[data-slot="testimonials-mobile-card-avatar"]');
  await expect(avatars.nth(0)).toHaveText("HS");
  await expect(avatars.nth(1)).toHaveText("PD");
  await expect(avatars.nth(2)).toHaveText("PO");
  // No ⋯, no quote, no desktop header.
  await expect(page.getByRole("button", { name: /More actions/ })).toHaveCount(0);
  await expect(page.locator('[data-slot="testimonials-list-header"]')).toBeHidden();
  await expect(page.getByText("Long-press a card to reorder")).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      appBar.getByRole("link", { name: "Add testimonial" }),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(first, lf.card, theme);
    await expectMatchesFigma(cards(page).nth(1), lf.card, theme);
    const circles = avatars.locator('[data-slot="avatar"]');
    await expectMatchesFigma(circles.nth(0), lf.avatar, theme);
    await expectMatchesFigma(circles.nth(1), lf.avatarWarning, theme);
    await expectMatchesFigma(circles.nth(2), lf.avatarMuted, theme);
    await expectMatchesFigma(
      first.locator('[data-slot="testimonials-mobile-card-handle"]'),
      lf.handle,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="testimonials-mobile-card-text"]'),
      lf.text,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="testimonials-mobile-card-edit"]'),
      lf.name,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="testimonials-mobile-card-line"]'),
      lf.line,
      theme,
    );
    await expectMatchesFigma(first.locator('[data-slot="status-badge"]'), lf.badge, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="testimonials-mobile-hint"]'),
      lf.hint,
      theme,
    );
  }
  await context.close();
});

test("[TST-050] list targets are at least 44px and nothing scrolls sideways", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const first = cards(page).first();
  await expectTarget44(
    first.locator('[data-slot="testimonials-mobile-card-handle"]'),
    "reorder handle",
  );
  await expectTarget44(first.locator('[data-slot="testimonials-mobile-card-edit"]'), "card");
  await expectTarget44(page.getByRole("link", { name: "Add testimonial" }), "app bar +");
  await expectTarget44(page.getByRole("link", { name: "Back" }), "app bar back");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[TST-050] the empty state in the card at 358 (strict Light/Dark); its Add testimonial opens the editor", async ({
  browser,
}) => {
  await resetTestimonials(db!, []);
  const { context, page } = await openPage(browser, "/admin/testimonials");
  const empty = page.locator('[data-slot="testimonials-mobile-empty"]');
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("No testimonials yet");
  await expect(page.getByText("Long-press a card to reorder")).toBeHidden();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(empty).toBeVisible();
    await expectMatchesFigma(empty, lf.empty, theme);
    await expectMatchesFigma(
      empty.locator('[data-slot="empty-state-icon"]'),
      emptyStateFigma.iconWrap,
      theme,
    );
  }
  await expectNoHorizontalOverflow(page);
  await empty.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
  await context.close();
});

test("[TST-050] touch (emulated): hold then drag reorders without scrolling or a context menu; a swipe scrolls and reorders nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await page.addStyleTag({
    content: '[data-testid="testimonials-mobile-list"] { padding-bottom: 1200px; }',
  });
  const touch = await finger(page);
  const orders: string[][] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/testimonials/order") && r.method() === "PUT")
      orders.push((r.postDataJSON() as { ids: string[] }).ids);
  });
  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const held = { x: from.x + 150, y: from.y + from.height / 2 };
  const saved = page.waitForRequest(
    (r) => r.url().endsWith("/api/admin/testimonials/order") && r.method() === "PUT",
  );
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  // The browser's long-press menu is refused on a held card.
  const menuRefused = await cards(page)
    .nth(2)
    .evaluate((el) => {
      const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      el.dispatchEvent(menu);
      return menu.defaultPrevented;
    });
  expect(menuRefused).toBe(true);
  const top = await scrollTop(page);
  await touch.move(held, { x: held.x, y: to.y + to.height / 2 }, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  expect(((await saved).postDataJSON() as { ids: string[] }).ids).toEqual([ids[2], ids[0], ids[1]]);
  await expect(cards(page).first()).toContainText(CLIENT);
  await expect(sheet(page)).toHaveCount(0);
  orders.length = 0;

  const card = (await cards(page).nth(1).boundingBox())!;
  const start = { x: card.x + 150, y: card.y + card.height / 2 };
  const before = await scrollTop(page);
  await touch.down(start.x, start.y);
  await touch.move(start, { x: start.x, y: start.y - 300 }, 10);
  await touch.up();
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(before + 100);
  await expect(page.locator("[data-moving]")).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(orders).toEqual([]);
  await expect(sheet(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(cards(page).first()).toContainText(CLIENT);
  await context.close();
});

test("[TST-050] keyboard reorder from a card's avatar saves the order; the ends are refused and said", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const live = page.locator('[data-slot="testimonials-mobile-live-region"]');
  const handles = page.locator('[data-slot="testimonials-mobile-card-handle"]');
  await expect(handles.first()).toHaveAccessibleName(`Reorder ${TEAMMATE}`);
  await handles.first().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(live).toHaveText(`${TEAMMATE} is already first, position 1 of 3.`);
  await page.keyboard.press("Escape");
  const last = handles.nth(2);
  await expect(last).toHaveAccessibleName(`Reorder ${CLIENT}`);
  await last.focus();
  const order = page.waitForRequest((r) => r.url().endsWith("/api/admin/testimonials/order"));
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(live).toHaveText(`${CLIENT}, position 2 of 3`);
  await page.keyboard.press("Space");
  expect(((await order).postDataJSON() as { ids: string[] }).ids).toEqual([ids[0], ids[2], ids[1]]);
  await expect(cards(page).nth(1)).toContainText(CLIENT);
  await context.close();
});

test("[TST-050] a card opens its editor and + opens a new one, in place; Back closes the sheet", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openCard(page, 2);
  await expect(page.getByRole("dialog", { name: "Edit testimonial" })).toBeVisible();
  await expect(field(page, "name").getByRole("textbox")).toHaveValue(CLIENT);
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe(ids[2]);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  const navigations: string[] = [];
  page.on("request", (r) => {
    // Prefetches of other routes (the tab bar's links) do not count; a load of this page would.
    const url = new URL(r.url());
    if (url.pathname === "/admin/testimonials" && (r.isNavigationRequest() || r.headers()["rsc"]))
      navigations.push(r.url());
  });
  await page.getByRole("link", { name: "Add testimonial" }).click();
  await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe("new");
  // Opened in place: no page navigation and no server round trip.
  expect(navigations).toEqual([]);
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add testimonial" })).toBeFocused();
  await context.close();
});

test("[TST-051] the bottom-sheet editor: grabber, header, single-column fields and the action bar (strict Light/Dark, OD-232)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toHaveAttribute("data-layout", "bottom");
    await expectMatchesFigma(sheet(page), sf.content, theme);
    const box = (await sheet(page).boundingBox())!;
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 12, 390, 832]);
    const slot = (name: string) => sheet(page).locator(`[data-slot="testimonial-sheet-${name}"]`);
    await expectMatchesFigma(slot("grabber"), sf.grabber, theme);
    await expectMatchesFigma(slot("grabber").locator("> div"), sf.handle, theme);
    await expectMatchesFigma(slot("header"), sf.header, theme);
    await expectMatchesFigma(slot("title"), sf.title, theme);
    await expectMatchesFigma(slot("description"), sf.subtitle, theme);
    await expectMatchesFigma(slot("close"), sf.close, theme);
    await expectMatchesFigma(slot("body"), sf.body, theme);
    await expectMatchesFigma(
      field(page, "quote").locator('[data-slot="textarea-field"]'),
      sf.quoteField,
      theme,
    );
    for (const name of ["name", "role", "company"]) {
      await expectMatchesFigma(
        field(page, name).locator('[data-slot="input-field"]'),
        sf.field,
        theme,
      );
    }
    await expectMatchesFigma(
      field(page, "initials").locator('[data-slot="input-field"]'),
      sf.fieldWithHelper,
      theme,
    );
    await expectMatchesFigma(sheet(page).getByTestId("testimonial-photo-row"), sf.photoRow, theme);
    await expectMatchesFigma(field(page, "show"), sf.show, theme);
    await expectMatchesFigma(bar(page), sf.actionBar, theme);
    await expectMatchesFigma(
      bar(page).getByRole("button", { name: "Save changes" }),
      sf.save,
      theme,
    );
    await expectMatchesFigma(bar(page).getByRole("button", { name: "Delete" }), sf.delete, theme);
  }
  // Single column: every field starts at the body's left padding.
  const lefts = await sheet(page)
    .locator('[data-slot^="testimonial-field-"]')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(lefts)).toEqual(new Set([16]));
  await context.close();
});

test("[TST-051] editor targets are 44px, nothing scrolls sideways, and Save from the action bar updates the card", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openCard(page, 0);
  await expectTarget44(sheet(page).getByRole("button", { name: "Close" }), "Close");
  await expectTarget44(bar(page).getByRole("button", { name: "Delete" }), "Delete link");
  await expectTarget44(bar(page).getByRole("button", { name: "Save changes" }), "Save changes");
  await expectTarget44(sheet(page).getByRole("switch", { name: "Show on site" }), "Show on site");
  await expectNoHorizontalOverflow(page);
  await field(page, "role").getByRole("textbox").fill("Staff Engineer");
  await expect(bar(page)).toContainText("Unsaved changes · 1 field");
  await bar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText("Testimonial saved")).toBeVisible();
  await expect(cards(page).first()).toContainText("Staff Engineer · Halcyon");
  await page.reload();
  await ready(page);
  await expect(cards(page).first()).toContainText("Staff Engineer · Halcyon");
  await context.close();
});

test("[TST-051] a dirty sheet asks the leave dialog on Close and on Back; the Delete link deletes after the confirm", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openCard(page, 0);
  await field(page, "company").getByRole("textbox").fill("Kestrel");
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(field(page, "company").getByRole("textbox")).toHaveValue("Kestrel");
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(cards(page).first()).toContainText("Engineering Lead · Halcyon");
  await openCard(page, 2);
  const del = bar(page).getByRole("button", { name: "Delete" });
  await del.click();
  await expect(deleteDialog(page)).toBeVisible();
  await deleteDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(deleteDialog(page)).toBeHidden();
  await expect(del).toBeFocused();
  await del.click();
  await deleteDialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Testimonial deleted")).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Add testimonial" })).toBeFocused();
  await context.close();
});

test("[TST-051] the delete confirm is a bottom sheet with 44px buttons (strict Light/Dark, OD-232)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await bar(page).getByRole("button", { name: "Delete" }).click();
    const dialog = deleteDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`The quote from ${TEAMMATE} is removed`);
    const box = (await dialog.boundingBox())!;
    expect([box.x, box.width, Math.round(box.y + box.height)]).toEqual([0, 390, 844]);
    await expectMatchesFigma(dialog, df.content, theme);
    await expectMatchesFigma(
      dialog.locator('[data-slot="testimonial-delete-dialog-grabber"]'),
      df.handle,
      theme,
    );
    for (const name of ["Cancel", "Delete"]) {
      await expectMatchesFigma(dialog.getByRole("button", { name }), df.button, theme);
      await expectTarget44(dialog.getByRole("button", { name }), `confirm ${name}`);
    }
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  }
  await context.close();
});

test("[TST-051] the focused field stays in view when the on-screen keyboard shrinks the viewport", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openCard(page, 0);
  const initials = field(page, "initials").getByRole("textbox");
  await initials.focus();
  // The keyboard (Android `resizes-content`, emulated): the viewport of this test's own headless page shrinks.
  await page.setViewportSize({ width: 390, height: 420 });
  await expect
    .poll(async () => {
      const [box, body, footer] = await Promise.all([
        initials.boundingBox(),
        sheet(page).locator('[data-slot="testimonial-sheet-body"]').boundingBox(),
        bar(page).boundingBox(),
      ]);
      return (
        box!.y >= body!.y &&
        box!.y + box!.height <= body!.y + body!.height &&
        box!.y + box!.height <= footer!.y &&
        footer!.y + footer!.height <= 420
      );
    })
    .toBe(true);
  await expect(initials).toBeFocused();
  await context.close();
});

test("[TST-085] at 390 axe is clean on the list, the editor (new and edit), the delete and leave dialogs (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/testimonials`);
    await ready(page);
    // Both layouts are in the DOM; only the shown one reaches assistive technology.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Testimonials");
    await expect(page.getByRole("button", { name: `Edit testimonial from ${CLIENT}` })).toHaveCount(
      1,
    );
    await axeClean(page, `list ${theme.mode}`);
    await page.getByRole("link", { name: "Add testimonial" }).click();
    await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
    await axeClean(page, `new editor ${theme.mode}`);
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await openCard(page, 0);
    await axeClean(page, `editor ${theme.mode}`);
    await expectNoHorizontalOverflow(page);
    await bar(page).getByRole("button", { name: "Delete" }).click();
    await expect(deleteDialog(page)).toBeVisible();
    await axeClean(page, `delete dialog ${theme.mode}`);
    await deleteDialog(page).getByRole("button", { name: "Cancel" }).click();
    await field(page, "company").getByRole("textbox").fill("Kestrel");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await axeClean(page, `leave dialog ${theme.mode}`);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toHaveCount(0);
  }
  await context.close();
});

test("[TST-052] the mobile Content list ends with the Testimonials row in the 108:4952 look ('3 quotes', count 3) and reaches the page (strict Light/Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/content");
  await revalidateCounts(page);
  await page.reload();
  const row = page.locator('[data-slot="content-row"]').last();
  await expect(row).toHaveAttribute("href", "/admin/testimonials");
  await expect(row).toContainText("Testimonials");
  await expect(row.locator('[data-slot="content-summary"]')).toHaveText("3 quotes");
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("3");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
    await expectMatchesFigma(
      row.locator('[data-slot="content-icon"] svg'),
      { width: 20, height: 20, radius: 0 },
      theme,
    );
  }
  await applyTheme(page, light);
  await row.click();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  await ready(page);
  await context.close();
});

test("[TST-025] the mobile Site tab lists the Testimonials row with its handle and switch, after Projects", async ({
  browser,
}) => {
  await resetLayout(db!);
  const { context, page } = await openPage(browser, "/admin/site");
  const row = page.locator('[data-slot="mobile-section-row"][data-section="testimonials"]');
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "Reorder Testimonials" })).toBeVisible();
  await expect(
    row.getByRole("switch", { name: "Show Testimonials on the homepage" }),
  ).toBeChecked();
  const order = await page
    .locator('[data-slot="mobile-section-row"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-section")));
  expect(order.indexOf("testimonials")).toBe(order.indexOf("projects") + 1);
  await context.close();
});

test("[TST-076] the mobile Site row 'Testimonials' matches Figma 109:5460 (strict Light/Dark)", async ({
  browser,
}) => {
  // As drawn, Testimonials is the last row of the list (no bottom stroke): the layout puts it last.
  await resetLayout(db!, [
    ...HOMEPAGE_LAYOUT_DEFAULTS.filter((s) => s.type !== "testimonials"),
    { type: "testimonials", visible: true },
  ]);
  try {
    const { context, page } = await openPage(browser, "/admin/site");
    const row = page.locator('[data-slot="mobile-section-row"][data-section="testimonials"]');
    await expect(row).toBeVisible();
    await expect(row.locator('[data-slot="mobile-section-label"]')).toHaveText("Testimonials");
    // Summary-free, as drawn: the label, the handle, the icon and the Switch only.
    await expect(row).not.toContainText("quote");
    const handle = row.getByRole("button", { name: "Reorder Testimonials" });
    const toggle = row.getByRole("switch", { name: "Show Testimonials on the homepage" });
    await expect(toggle).toBeChecked();
    for (const theme of themes) {
      await applyTheme(page, theme);
      await expect(row).toBeVisible();
      await expectMatchesFigma(row, rf.row, theme);
      await expectMatchesFigma(row.locator("xpath=.."), rf.list, theme);
      await expectMatchesFigma(handle.locator("svg"), rf.handleIcon, theme);
      await expectMatchesFigma(
        row.locator('[data-slot="mobile-section-icon"] svg'),
        rf.icon,
        theme,
      );
      await expectMatchesFigma(row.locator('[data-slot="mobile-section-label"]'), rf.label, theme);
      await expectMatchesFigma(toggle, rf.switch, theme);
      // Positions inside the row, as drawn.
      const origin = (await row.boundingBox())!;
      const x = async (l: Locator) => Math.round((await l.boundingBox())!.x - origin.x);
      const top = async (l: Locator) => Math.round((await l.boundingBox())!.y - origin.y);
      expect(await x(handle.locator("svg"))).toBe(at.handleIcon);
      expect(await top(handle.locator("svg"))).toBe(at.iconTop);
      expect(await x(row.locator('[data-slot="mobile-section-icon"] svg'))).toBe(at.icon);
      expect(await top(row.locator('[data-slot="mobile-section-icon"] svg'))).toBe(at.iconTop);
      expect(await x(row.locator('[data-slot="mobile-section-label"]'))).toBe(at.label);
      const sw = (await toggle.boundingBox())!;
      expect(Math.round(sw.x + sw.width - origin.x)).toBe(at.switchEnd);
    }
    await expectTarget44(handle, "Site row handle");
    await expectTarget44(toggle, "Site row switch");
    await expectNoHorizontalOverflow(page);
    await context.close();
  } finally {
    await resetLayout(db!);
  }
});
