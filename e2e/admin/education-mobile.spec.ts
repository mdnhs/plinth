import { randomBytes } from "node:crypto";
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
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  educationContentRowFigma as cf,
  mobileEducationListFigma as lf,
  mobileEducationSheetFigma as sf,
} from "../../src/features/education/components/admin/mobile-education.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { education, educationOrder, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_EDUCATION, seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin Education at 390x844 with touch (EDU-050, EDU-051, EDU-085 mobile, EDU-076 Content row), production server
// on the Neon test branch. Figma: only the Content row 108:4952 is drawn; the cards, the bottom-sheet editor and its
// action bar are undrawn (OD-166, OD-172) and are strict against the nearest looks (108:5173, 116:809, 109:4940,
// 109:4927).
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
const ids: string[] = [];

const ip = () => `10.96.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes = [light, dark];

type Row = Omit<typeof education.$inferInsert, "id" | "position" | "version">;
const SAMPLE: Row = { ...SAMPLE_EDUCATION[0]! };
const COURSE: Row = {
  ...SAMPLE,
  type: "course",
  degree: "Advanced React Patterns",
  institution: "Frontend Masters",
  location: "",
  startYear: 2024,
  endYear: null,
  result: "",
  visible: false,
};
const CERTIFICATE: Row = {
  ...SAMPLE,
  type: "certificate",
  degree: "AWS Cloud Practitioner",
  institution: "Amazon Web Services",
  location: "Online",
  startYear: 2022,
  endYear: 2022,
  result: "",
};
const DEGREE = SAMPLE.degree;

async function resetEducation(target: Db, rows: Row[] = [SAMPLE, COURSE, CERTIFICATE]) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(education);
  await target.delete(educationOrder);
  ids.length = 0;
  for (const [position, row] of rows.entries()) {
    const [inserted] = await target
      .insert(education)
      .values({ ...row, position })
      .returning({ id: education.id });
    ids.push(inserted!.id);
  }
  await target
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: `${prodOrigin}/e2e-media`,
    })
    .where(eq(siteSettings.id, 1));
}

async function openPage(browser: Browser, path: string) {
  // The mobile-390 project's device: 390x844 with touch (as playwright.config.ts).
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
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
    // Delete through the API so the cached public reads (tag `education`, nav count, summary) are revalidated.
    const request = await playwright.request.newContext();
    const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
    await request.post(`${prodOrigin}/api/auth/sign-in/email`, {
      headers,
      data: { email: owner.email, password: owner.password },
    });
    await request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
      headers,
      data: { code: totp(owner.secret) },
    });
    const list = await request.get(`${prodOrigin}/api/admin/education`).catch(() => null);
    const items = list?.ok()
      ? ((await list.json()).items as { id: string; version: number }[])
      : [];
    for (const item of items) {
      await request
        .delete(`${prodOrigin}/api/admin/education/${item.id}`, {
          headers: { origin: prodOrigin },
          data: { version: item.version },
        })
        .catch(() => {});
    }
    await request.dispose();
  }
  if (db) {
    await db.delete(education).catch(() => {});
    await db.delete(educationOrder).catch(() => {});
    await db
      .update(siteSettings)
      .set({
        storageAccountId: null,
        storageBucket: null,
        storageAccessKeyId: null,
        storagePublicBaseUrl: null,
      })
      .where(eq(siteSettings.id, 1))
      .catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  onlyMobile(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetEducation(db!);
});

const cards = (page: Page) => page.getByTestId("education-mobile-card");
const sheet = (page: Page) => page.locator('[data-slot="education-sheet"]');
const bar = (page: Page) => sheet(page).locator('[data-slot="mobile-action-bar"]');
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });

/** The page has hydrated: the mobile cards are on screen. */
async function ready(page: Page) {
  await expect(cards(page).first()).toBeVisible();
  await expect(page.locator('[data-slot="mobile-app-bar"]')).toBeVisible();
}

async function openCard(page: Page, name: string) {
  await page.getByRole("button", { name: `Edit ${name}` }).click();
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
    const body = document.querySelector('[data-slot="education-sheet-body"]');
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

test("[EDU-050] the mobile list: app bar, cards and hint (strict Light/Dark, the 108:5173 look, OD-172)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  const appBar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(appBar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Education");
  await expect(appBar.getByRole("link", { name: "Add education" })).toHaveAttribute(
    "href",
    "/admin/education?edit=new",
  );
  await expect(appBar.getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/content",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  const first = cards(page).first();
  await expect(first).toContainText(DEGREE);
  await expect(first).toContainText(`${SAMPLE.institution} · 2019 – 2023`);
  await expect(first).toContainText("Published");
  await expect(cards(page).nth(1)).toContainText("Frontend Masters · 2024 – Present");
  await expect(cards(page).nth(1)).toContainText("Draft");
  await expect(page.getByRole("button", { name: /More actions/ })).toHaveCount(0);
  await expect(page.getByRole("radiogroup")).toHaveCount(0);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      appBar.getByRole("link", { name: "Add education" }),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(first, lf.card, theme);
    await expectMatchesFigma(
      first.locator('[data-slot="education-mobile-card-icon"]'),
      lf.icon,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="education-mobile-card-handle"]'),
      lf.handle,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="education-mobile-card-text"]'),
      lf.text,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="education-mobile-card-edit"]'),
      lf.degree,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="education-mobile-card-line"]'),
      lf.line,
      theme,
    );
    await expectMatchesFigma(first.locator('[data-slot="status-badge"]'), lf.badge, theme);
    await expectMatchesFigma(page.locator('[data-slot="education-mobile-hint"]'), lf.hint, theme);
  }
  await context.close();
});

test("[EDU-050] list targets are at least 44px, nothing scrolls sideways and the desktop tip is not shown", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await expectTarget44(page.getByRole("button", { name: `Reorder ${DEGREE}` }), "reorder handle");
  await expectTarget44(page.getByRole("button", { name: `Edit ${DEGREE}` }), "card");
  await expectTarget44(page.getByRole("link", { name: "Add education" }), "app bar +");
  await expectTarget44(page.getByRole("link", { name: "Back" }), "app bar back");
  await expect(page.locator('[data-slot="education-list-tip"]')).toBeHidden();
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[EDU-050] a long press drags a card to a new position and saves the order", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const order = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/education/order") && r.request().method() === "PUT",
  );
  await page.mouse.move(from.x + 200, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  await page.mouse.move(to.x + 200, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  const saved = await order;
  expect(saved.ok()).toBe(true);
  expect((saved.request().postDataJSON() as { ids: string[] }).ids).toEqual([
    ids[2],
    ids[0],
    ids[1],
  ]);
  // The drop does not open the editor.
  await expect(sheet(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(cards(page).first()).toContainText("AWS Cloud Practitioner");
  await context.close();
});

test("[EDU-050] touch (emulated): hold then drag reorders without scrolling; a swipe scrolls and reorders nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await page.addStyleTag({
    content: '[data-testid="education-mobile-list"] { padding-bottom: 1200px; }',
  });
  const touch = await finger(page);
  const orders: string[][] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/education/order") && r.method() === "PUT")
      orders.push((r.postDataJSON() as { ids: string[] }).ids);
  });
  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const held = { x: from.x + 150, y: from.y + from.height / 2 };
  const saved = page.waitForRequest(
    (r) => r.url().endsWith("/api/admin/education/order") && r.method() === "PUT",
  );
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  const top = await scrollTop(page);
  await touch.move(held, { x: held.x, y: to.y + to.height / 2 }, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  expect(((await saved).postDataJSON() as { ids: string[] }).ids).toEqual([ids[2], ids[0], ids[1]]);
  await expect(cards(page).first()).toContainText("AWS Cloud Practitioner");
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
  await context.close();
});

test("[EDU-050] keyboard reorder from a card's icon tile saves the order; the ends are refused and said", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  const live = page.locator('[data-slot="education-mobile-live-region"]');
  const first = page.getByRole("button", { name: `Reorder ${DEGREE}` });
  await first.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(live).toHaveText(`${DEGREE} is already first, position 1 of 3.`);
  await page.keyboard.press("Escape");
  const handle = page.getByRole("button", { name: "Reorder Advanced React Patterns" });
  await handle.focus();
  const order = page.waitForRequest((r) => r.url().endsWith("/api/admin/education/order"));
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expect(live).toHaveText("Advanced React Patterns, position 3 of 3");
  await page.keyboard.press("Space");
  expect(((await order).postDataJSON() as { ids: string[] }).ids).toEqual([ids[0], ids[2], ids[1]]);
  await expect(cards(page).nth(2)).toContainText("Advanced React Patterns");
  await context.close();
});

test("[EDU-050] a card opens its editor and + opens a new one, in place; Back closes the sheet", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openCard(page, DEGREE);
  await expect(page.getByRole("dialog", { name: "Edit education" })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe(ids[0]);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Edit ${DEGREE}` })).toBeVisible();
  const navigations: string[] = [];
  page.on("request", (r) => {
    // Prefetches of other routes (the tab bar's links) do not count; a load of this page would.
    const url = new URL(r.url());
    if (url.pathname === "/admin/education" && (r.isNavigationRequest() || r.headers()["rsc"]))
      navigations.push(r.url());
  });
  await page.getByRole("link", { name: "Add education" }).click();
  await expect(page.getByRole("dialog", { name: "Add education" })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe("new");
  // Opened in place: no page navigation and no server round trip.
  expect(navigations).toEqual([]);
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add education" })).toBeFocused();
  await context.close();
});

test("[EDU-051] the bottom-sheet editor: grabber, header, single-column fields and the action bar (strict Light/Dark, OD-172)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/education?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toHaveAttribute("data-layout", "bottom");
    await expectMatchesFigma(sheet(page), sf.content, theme);
    const box = (await sheet(page).boundingBox())!;
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 12, 390, 832]);
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-grabber"]'),
      sf.grabber,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-grabber"] > div'),
      sf.handle,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-header"]'),
      sf.header,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-title"]'),
      sf.title,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-description"]'),
      sf.subtitle,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-close"]'),
      sf.close,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-sheet-body"]'),
      sf.body,
      theme,
    );
    for (const field of ["degree", "institution", "location"]) {
      await expectMatchesFigma(
        sheet(page).locator(`[data-slot="education-field-${field}"]`),
        sf.field,
        theme,
      );
    }
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-field-years"]'),
      sf.years,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="education-field-result"]'),
      sf.fieldWithHelper,
      theme,
    );
    await expectMatchesFigma(bar(page), sf.actionBar, theme);
    await expectMatchesFigma(
      bar(page).getByRole("button", { name: "Save changes" }),
      sf.save,
      theme,
    );
    await expectMatchesFigma(bar(page).getByRole("button", { name: "Delete" }), sf.delete, theme);
  }
  await context.close();
});

test("[EDU-051] editor targets are 44px, nothing scrolls sideways, and Save from the action bar updates the card", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openCard(page, DEGREE);
  await expectTarget44(sheet(page).getByRole("button", { name: "Close" }), "Close");
  await expectTarget44(bar(page).getByRole("button", { name: "Delete" }), "Delete link");
  await expectTarget44(bar(page).getByRole("button", { name: "Save changes" }), "Save changes");
  for (const type of ["Degree", "Course", "Certificate"]) {
    await expectTarget44(sheet(page).getByRole("radio", { name: type }), `type ${type}`);
  }
  await expectTarget44(sheet(page).getByRole("switch", { name: "Show on site" }), "Show on site");
  await expectNoHorizontalOverflow(page);
  await sheet(page).getByLabel("Location").fill("Braga, Portugal");
  await expect(bar(page)).toContainText("Unsaved changes · 1 field");
  await bar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText("Education saved")).toBeVisible();
  await expect(cards(page).first()).toContainText(DEGREE);
  await page.reload();
  await openCard(page, DEGREE);
  await expect(sheet(page).getByLabel("Location")).toHaveValue("Braga, Portugal");
  await context.close();
});

test("[EDU-051] a dirty sheet asks the leave dialog on Close and on Back; the Delete link deletes after the confirm", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openCard(page, DEGREE);
  await sheet(page).getByLabel("Location").fill("Braga, Portugal");
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await openCard(page, "AWS Cloud Practitioner");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Entry deleted")).toBeVisible();
  await expect(cards(page)).toHaveCount(2);
  await context.close();
});

test("[EDU-051] the focused field stays in view when the on-screen keyboard shrinks the viewport", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openCard(page, DEGREE);
  const result = sheet(page).getByLabel("Result (optional)");
  await result.focus();
  // The keyboard (Android `resizes-content`, emulated): the viewport of this test's own headless page shrinks.
  await page.setViewportSize({ width: 390, height: 420 });
  await expect
    .poll(async () => {
      const [field, body, footer] = await Promise.all([
        result.boundingBox(),
        sheet(page).locator('[data-slot="education-sheet-body"]').boundingBox(),
        bar(page).boundingBox(),
      ]);
      return (
        field!.y >= body!.y &&
        field!.y + field!.height <= body!.y + body!.height &&
        field!.y + field!.height <= footer!.y &&
        footer!.y + footer!.height <= 420
      );
    })
    .toBe(true);
  await expect(result).toBeFocused();
  await context.close();
});

test("[EDU-051] an overlaying keyboard (fake visualViewport): Save stays above it, the field in view, a pinch zoom moves nothing", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  // iOS Safari / Chrome Android default: the keyboard overlays the page. window.innerHeight stays 844; only the
  // visual viewport shrinks and pans. The page gets a controllable stand-in (`window.__vv`).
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
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/admin/education`);
  await ready(page);
  await openCard(page, DEGREE);
  const result = sheet(page).getByLabel("Result (optional)");
  await result.focus();
  const setViewport = (patch: Record<string, number>, events: ("resize" | "scroll")[]) =>
    page.evaluate(
      ({ patch, events }) => {
        const vv = (window as unknown as { __vv: EventTarget & Record<string, number> }).__vv;
        Object.assign(vv, patch);
        for (const type of events) vv.dispatchEvent(new Event(type));
      },
      { patch, events },
    );
  /** The visible band [top, bottom) of the fake visual viewport, in layout coordinates. */
  const expectAboveKeyboard = async (top: number, bottom: number) => {
    await expect
      .poll(async () =>
        Math.round(
          (await sheet(page).boundingBox())!.y + (await sheet(page).boundingBox())!.height,
        ),
      )
      .toBe(bottom);
    const barBox = (await bar(page).boundingBox())!;
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(bottom);
    const save = (await bar(page).getByRole("button", { name: "Save changes" }).boundingBox())!;
    expect(save.y).toBeGreaterThanOrEqual(top);
    expect(save.y + save.height).toBeLessThanOrEqual(bottom);
    await expect
      .poll(async () => {
        const field = (await result.boundingBox())!;
        return field.y >= top && field.y + field.height <= barBox.y;
      })
      .toBe(true);
  };

  // The keyboard opens over the page: 300px of it.
  await setViewport({ height: 544 }, ["resize"]);
  await expectAboveKeyboard(0, 544);
  await expect(sheet(page)).toHaveAttribute("data-keyboard", "open");
  // The footer drops its 30px safe-area padding while the keyboard covers the home indicator.
  expect(await bar(page).evaluate((el) => getComputedStyle(el).paddingBottom)).toBe("12px");
  // The viewport pans (offsetTop 100) without a resize: the sheet follows on the scroll event.
  await setViewport({ offsetTop: 100, pageTop: 100 }, ["scroll"]);
  await expectAboveKeyboard(100, 644);
  await expect(result).toBeFocused();
  // A pinch zoom shrinks and moves the visual viewport too: the sheet stays where it was.
  const before = (await sheet(page).boundingBox())!;
  await setViewport({ scale: 1.5, height: 363, offsetTop: 180 }, ["resize", "scroll"]);
  await page.waitForTimeout(100);
  expect(await sheet(page).boundingBox()).toEqual(before);
  // Zoom back and close the keyboard: the sheet returns to the bottom of the screen with its padding.
  await setViewport({ scale: 1, height: 844, offsetTop: 0, pageTop: 0 }, ["resize", "scroll"]);
  await expect
    .poll(async () =>
      Math.round((await sheet(page).boundingBox())!.y + (await sheet(page).boundingBox())!.height),
    )
    .toBe(844);
  await expect(sheet(page)).not.toHaveAttribute("data-keyboard");
  expect(await bar(page).evaluate((el) => getComputedStyle(el).paddingBottom)).toBe("30px");
  await context.close();
});

test("[EDU-051] after a delete focus goes to the app bar +; Cancel in the confirm returns it to the Delete link", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openCard(page, "AWS Cloud Practitioner");
  const del = bar(page).getByRole("button", { name: "Delete" });
  await del.focus();
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(del).toBeFocused();
  await page.keyboard.press("Enter");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Entry deleted")).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add education" })).toBeFocused();
  await context.close();
});

test("[EDU-085] at 390 axe is clean on the list, the editor (new and edit), the delete and leave dialogs (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/education");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/education`);
    await ready(page);
    // Both layouts are in the DOM; only the shown one reaches assistive technology.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Education");
    expect(
      await page
        .locator('[data-slot="education-live-region"], [data-slot="education-mobile-live-region"]')
        .evaluateAll((els) => els.filter((el) => el.checkVisibility()).length),
    ).toBe(1);
    await axeClean(page, `list ${theme.mode}`);
    await page.getByRole("link", { name: "Add education" }).click();
    await expect(page.getByRole("dialog", { name: "Add education" })).toBeVisible();
    await axeClean(page, `new editor ${theme.mode}`);
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await openCard(page, DEGREE);
    await axeClean(page, `editor ${theme.mode}`);
    await expectNoHorizontalOverflow(page);
    await bar(page).getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
    await expect(confirm).toBeVisible();
    await axeClean(page, `delete dialog ${theme.mode}`);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await sheet(page).getByLabel("Location").fill("Braga, Portugal");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await axeClean(page, `leave dialog ${theme.mode}`);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toHaveCount(0);
  }
  await context.close();
});

test("[EDU-076] the mobile Content row shows the count and summary and matches Figma 108:4952 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/content");
  // The rows were written straight to the database: an unchanged reorder revalidates the cached count.
  const list = (await (await context.request.get(`${prodOrigin}/api/admin/education`)).json()) as {
    items: { id: string }[];
    orderVersion: number;
  };
  await context.request.put(`${prodOrigin}/api/admin/education/order`, {
    headers: { origin: prodOrigin },
    data: { ids: list.items.map((i) => i.id), version: list.orderVersion },
  });
  await page.reload();
  const row = page.locator('[data-slot="content-row"]', { hasText: "Education" });
  // Two visible entries (the course is hidden), OD-169 (a).
  await expect(row).toContainText("2 entries");
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("2");
  await expect(row).toHaveAttribute("href", "/admin/education");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(row, "content-row-education", {
    // Figma's summary is "BSc CSE · 2019 – 2023" (an abbreviation no field holds); OD-169 (a) shows "N entries".
    // The line is masked; the label, icon, count and box are compared.
    maskElements: [row.getByText("2 entries")],
    iconBudget: 44,
  });
  await context.close();
});
