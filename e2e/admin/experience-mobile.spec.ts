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
  actionsSheetFigma as sf,
  contentRowFigma as cf,
  mobileEditFigma as ef,
  mobileGalleryFigma as gf,
  mobileListFigma as lf,
} from "../../src/features/experience/components/admin/mobile-experience.figma";
import { createDb, type Db } from "../../src/server/db/client";
import {
  experience,
  experienceOrder,
  experienceSlugRedirect,
  siteSettings,
  user,
  type ExperienceSnapshotRow,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin mobile at 390x844 (EXP-050..EXP-053, EXP-085 mobile, EXP-078 Content row), production server on the
// Neon test branch. Figma: 108:5117, 108:5227, 109:4940, 2062:13710, 108:4934.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
const ids: string[] = [];

const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes = [light, dark];
const DAY = 24 * 60 * 60 * 1000;
/** Card corners (radius 14) on `app-background`: anti-aliasing of the arcs. */
const CARD_CORNERS = 28;

function photo(n: number, caption: string) {
  const base = `uploads/2026/e2e00000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    id: `e2e-photo-${n}`,
    key: `${base}-w1600.webp`,
    variants: [
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ],
    width: 1600,
    height: 1067,
    caption,
  };
}

/** The roles of `108:5117` (initials logos, OD-95); the third is a draft for the sheet rules (EXP-051). */
function roles(): (ExperienceSnapshotRow & { status: "published" | "draft"; updatedAt: Date })[] {
  const base = {
    location: "Lisbon, Portugal",
    employmentType: "full-time" as const,
    logoKey: null,
    logoVariants: [],
    details: { type: "doc", content: [{ type: "paragraph" }] } as ExperienceSnapshotRow["details"],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
    skills: [],
  };
  return [
    {
      ...base,
      slug: "kestrel-labs",
      role: "Software Engineer",
      company: "Kestrel Labs",
      startMonth: "2026-08",
      endMonth: null,
      isCurrent: true,
      summary:
        "Own features end-to-end from planning through deployment, translating business requirements into scalable technical solutions.",
      gallery: [
        photo(1, "Sprint planning"),
        photo(2, "My desk at Kestrel Labs"),
        photo(3, "Office"),
        photo(4, "Pair programming"),
        photo(5, ""),
      ],
      status: "published",
      updatedAt: new Date(Date.now() - 2 * DAY),
    },
    {
      ...base,
      slug: "halcyon-software",
      role: "Software Engineer",
      company: "Halcyon Software",
      startMonth: "2025-07",
      endMonth: "2026-08",
      isCurrent: false,
      summary: "Built product features.",
      status: "published",
      updatedAt: new Date(Date.now() - 21 * DAY),
    },
    {
      ...base,
      slug: "halcyon-software-2",
      role: "Jr. Software Engineer",
      company: "Halcyon Software",
      startMonth: "2022-10",
      endMonth: "2025-06",
      isCurrent: false,
      summary: "Learned the ropes.",
      status: "draft",
      updatedAt: new Date(Date.now() - 21 * DAY),
    },
  ];
}

async function resetExperience(target: Db) {
  await seed(target);
  await target.delete(experienceSlugRedirect);
  await target.delete(experience);
  await target.delete(experienceOrder);
  ids.length = 0;
  for (const [position, role] of roles().entries()) {
    const { status, updatedAt, ...snapshot } = role;
    const [row] = await target
      .insert(experience)
      .values({
        ...snapshot,
        status,
        position,
        publishedAt: status === "published" ? updatedAt : null,
        updatedAt,
        detailsText: "",
      })
      .returning({ id: experience.id });
    ids.push(row!.id);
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

async function openPage(browser: Browser, path: string, { touch = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...(touch ? { hasTouch: true, isMobile: true } : {}),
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

/** The page has hydrated after a (theme) reload: the mobile layout is on screen. */
async function ready(page: Page) {
  if (page.url().includes("/admin/experience/")) {
    await expect(page.getByTestId("experience-mobile-basics")).toBeVisible();
    await expect(page.locator('[data-slot="rich-text-document"]')).toBeVisible();
  } else {
    await expect(page.getByTestId("experience-mobile-card").first()).toBeVisible();
  }
}

/** A touch target of at least 44x44: the edges of the 44px square around its centre hit the control. */
async function expectTarget44(locator: Locator, name: string) {
  // Centred, so the docked bars (app bar, action bar) do not cover it.
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const hits = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // Edge midpoints of the 44px square (a round or rounded target's corners are outside its hit shape).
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

/** The accent-500 colour (not a semantic token) resolved from its CSS variable. */
async function accent500(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement("span");
    document.body.append(probe);
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--accent-500");
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
}

/**
 * One emulated finger (Chrome DevTools Protocol `Input.dispatchTouchEvent`, the touch emulation Playwright's `tap`
 * uses): Chrome turns these into touch and pointer events and its own gestures (scroll), so a swipe scrolls the page
 * unless a non-passive touchmove listener cancels it. This is emulation on desktop Chromium, not a real device.
 */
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

/** The scroll position of the admin page (the document or the shell's scroller, whichever scrolls). */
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
    // Delete through the API so the cached public reads and the nav count are revalidated (Task 4 note).
    await db.delete(experienceSlugRedirect).catch(() => {});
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
    const list = await request.get(`${prodOrigin}/api/admin/experience`).catch(() => null);
    const items = list?.ok()
      ? ((await list.json()).items as { id: string; version: number }[])
      : [];
    for (const item of items) {
      await request
        .delete(`${prodOrigin}/api/admin/experience/${item.id}`, {
          headers: { origin: prodOrigin },
          data: { version: item.version },
        })
        .catch(() => {});
    }
    await request.dispose();
  }
  if (db) {
    await db.delete(experience).catch(() => {});
    await db.delete(experienceOrder).catch(() => {});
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
  await resetExperience(db!);
});

const cards = (page: Page) => page.getByTestId("experience-mobile-card");

test("[EXP-050] the mobile list matches Figma 108:5117 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await expect(cards(page)).toHaveCount(3);
  const bar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(bar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Experience");
  await expect(bar.getByRole("link", { name: "Add experience" })).toHaveAttribute(
    "href",
    "/admin/experience/new",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      bar.getByRole("link", { name: "Add experience" }),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(
      page.getByRole("radiogroup", { name: "Filter roles" }),
      lf.filter,
      theme,
    );
    const first = cards(page).first();
    await expectMatchesFigma(first, lf.card, theme);
    await expectMatchesFigma(
      first.locator('[data-slot="experience-mobile-card-top"]'),
      lf.top,
      theme,
    );
    await expectMatchesFigma(cards(page).nth(1).locator('[data-slot="logo-tile"]'), lf.logo, theme);
    await expectMatchesFigma(
      first.locator('[data-slot="experience-mobile-card-link"]'),
      lf.role,
      theme,
    );
    await expectMatchesFigma(first.getByText("Kestrel Labs", { exact: true }), lf.company, theme);
    await expectMatchesFigma(
      first.locator('[data-slot="experience-mobile-card-more"]'),
      lf.more,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="experience-mobile-card-bottom"]'),
      lf.bottom,
      theme,
    );
    await expectMatchesFigma(
      first.locator('[data-slot="experience-mobile-card-bottom"] > span').first(),
      lf.period,
      theme,
    );
    await expectMatchesFigma(first.getByText("Present", { exact: true }), lf.present, theme);
    await expectMatchesFigma(page.locator('[data-slot="experience-mobile-hint"]'), lf.hint, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="experience-mobile-filter"]'),
    "experience-mobile-filter",
  );
  await expectScreenshotMatchesFigma(cards(page).first(), "experience-mobile-card", {
    // KL is drawn as initials on `primary` (strict above on row 2); row 1's tile is masked like the desktop list.
    maskElements: [cards(page).first().locator('[data-slot="logo-tile"]')],
    cornerCap: CARD_CORNERS,
    iconBudget: 12,
  });
  await context.close();
});

test("[EXP-050] list targets are at least 44px and nothing scrolls sideways", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await ready(page);
  const first = cards(page).first();
  await expectTarget44(first.getByRole("button", { name: /^Reorder / }), "reorder handle");
  await expectTarget44(first.getByRole("button", { name: /^More actions/ }), "more button");
  for (const name of [/^All · /, /^Published · /, /^Drafts · /]) {
    await expectTarget44(page.getByRole("radio", { name }), `filter ${name.source}`);
  }
  await first.getByRole("button", { name: /^More actions/ }).click();
  const sheet = page.getByRole("dialog", { name: "Software Engineer" });
  for (const name of ["Edit", "View on site", "Duplicate", "Move to drafts", "Delete"]) {
    const row = sheet.getByRole("link", { name }).or(sheet.getByRole("button", { name }));
    await expectTarget44(row, `sheet row ${name}`);
  }
  await page.keyboard.press("Escape");
  await expectTarget44(page.getByRole("link", { name: "Add experience" }), "app bar +");
  await expectTarget44(page.getByRole("link", { name: "Back" }), "app bar back");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[EXP-050] a long press drags a card to a new position and saves the order", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await ready(page);
  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const order = page.waitForRequest(
    (r) => r.url().endsWith("/api/admin/experience/order") && r.method() === "PUT",
  );
  await page.mouse.move(from.x + 200, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  await page.mouse.move(to.x + 200, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  const body = (await order).postDataJSON() as { ids: string[] };
  expect(body.ids).toEqual([ids[2], ids[0], ids[1]]);
  await expect(cards(page).first()).toContainText("Jr. Software Engineer");
  // The release did not open the card's editor.
  expect(new URL(page.url()).pathname).toBe("/admin/experience");
  await context.close();
});

test("[EXP-050] touch (emulated): hold then drag reorders and saves; a swipe scrolls and reorders nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience", { touch: true });
  await ready(page);
  // Room to scroll: the swipe below must be able to move the page.
  await page.addStyleTag({
    content: '[data-testid="experience-mobile-list"] { padding-bottom: 1200px; }',
  });
  const touch = await finger(page);
  const orders: string[][] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/experience/order") && r.method() === "PUT")
      orders.push((r.postDataJSON() as { ids: string[] }).ids);
  });

  // Hold card 3 still past the long press, then drag it over card 1: it moves, the page stays put, the order saves.
  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const held = { x: from.x + 150, y: from.y + from.height / 2 };
  const saved = page.waitForRequest(
    (r) => r.url().endsWith("/api/admin/experience/order") && r.method() === "PUT",
  );
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  const top = await scrollTop(page);
  await touch.move(held, { x: held.x, y: to.y + to.height / 2 }, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  expect(((await saved).postDataJSON() as { ids: string[] }).ids).toEqual([ids[2], ids[0], ids[1]]);
  await expect(cards(page).first()).toContainText("Jr. Software Engineer");
  orders.length = 0;

  // A swipe up from the middle of card 2: the page scrolls, nothing lifts or saves. (Last: Chrome dispatches the
  // touches of a gesture that starts during a fling without waiting for listeners, so a held card would not block.)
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
  expect(new URL(page.url()).pathname).toBe("/admin/experience");
  await context.close();
});

test("[EXP-050] the long-press hint shows only while reordering is on; a desktop ?q= is ignored on mobile", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience?tab=published");
  await ready(page);
  await expect(page.getByText("Long-press a card to reorder")).toHaveCount(0);
  await page.goto(`${prodOrigin}/admin/experience?q=kestrel`);
  await ready(page);
  await expect(cards(page)).toHaveCount(3);
  await expect(page.getByText("Long-press a card to reorder")).toBeVisible();
  await expect(
    cards(page)
      .first()
      .getByRole("button", { name: /^Reorder / }),
  ).toBeEnabled();
  await context.close();
});

test("[EXP-050] keyboard reorder from a card's handle saves the order", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await ready(page);
  const handle = cards(page).nth(1).getByRole("button", { name: "Reorder Software Engineer" });
  await handle.focus();
  const order = page.waitForRequest((r) => r.url().endsWith("/api/admin/experience/order"));
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  expect(((await order).postDataJSON() as { ids: string[] }).ids).toEqual([ids[0], ids[2], ids[1]]);
  await expect(page.getByText(/Dropped Software Engineer, position 3 of 3/)).toBeAttached();
  await context.close();
});

test("[EXP-051] the actions sheet matches Figma 108:5278 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await cards(page)
      .first()
      .getByRole("button", { name: /^More actions/ })
      .click();
    const sheet = page.getByRole("dialog", { name: "Software Engineer" });
    await expect(sheet).toBeVisible();
    await expectMatchesFigma(sheet, sf.content, theme);
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-grabber"]'),
      sf.grabber,
      theme,
    );
    await expectMatchesFigma(sheet.locator('[data-slot="actions-sheet-handle"]'), sf.handle, theme);
    await expectMatchesFigma(sheet.locator('[data-slot="actions-sheet-header"]'), sf.header, theme);
    await expectMatchesFigma(sheet.locator('[data-slot="sheet-title"]'), sf.title, theme);
    await expectMatchesFigma(sheet.locator('[data-slot="sheet-description"]'), sf.subtitle, theme);
    await expectMatchesFigma(sheet.getByRole("button", { name: "Duplicate" }), sf.item, theme);
    await expectMatchesFigma(sheet.getByRole("button", { name: "Delete" }), sf.destructive, theme);
    await expectMatchesFigma(
      sheet.locator('[data-slot="actions-sheet-separator"]'),
      sf.separator,
      theme,
    );
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  }
  await applyTheme(page, light);
  await ready(page);
  await cards(page)
    .first()
    .getByRole("button", { name: /^More actions/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Software Engineer" });
  await expect(sheet).toBeVisible();
  // Rows are focusable buttons: move focus off the first row so no focus ring is drawn.
  await page.mouse.move(0, 0);
  await expectScreenshotMatchesFigma(sheet, "experience-actions-sheet", {
    // Measured 112 for the five 22px icons (8 + 5 x 24 = 128).
    iconBudget: 24,
    // Measured 433 in the four corners: the export keeps the phone frame's 28px rounded bottom corners (the sheet's
    // own bottom corners are square, strict above) and Figma's canvas grey under the top corners where the page has
    // the 45% scrim. Radii are strict above.
    extraBudget: 440,
    // The top corner zones on the scrim: measured 17 each.
    cornerCap: 24,
  });
  await context.close();
});

test("[EXP-051] the sheet follows the row-menu rules: draft rows, duplicate and confirmed delete", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await ready(page);
  await cards(page)
    .nth(2)
    .getByRole("button", { name: /^More actions/ })
    .click();
  let sheet = page.getByRole("dialog", { name: "Jr. Software Engineer" });
  await expect(sheet.getByText("Halcyon Software · Draft")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Move to drafts" })).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "View on site" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText("Role duplicated")).toBeVisible();
  await expect(cards(page)).toHaveCount(4);

  await cards(page)
    .first()
    .getByRole("button", { name: /^More actions/ })
    .click();
  sheet = page.getByRole("dialog", { name: "Software Engineer" });
  await expect(sheet.getByRole("link", { name: "Edit" })).toHaveAttribute(
    "href",
    `/admin/experience/${ids[0]}`,
  );
  await sheet.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this role?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Role deleted")).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  await expect(page.getByText("Kestrel Labs", { exact: true })).toHaveCount(0);
  await context.close();
});

test("[EXP-052] the mobile editor matches Figma 109:4940 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await ready(page);
  const bar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(bar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Edit experience");
  await expect(bar.getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/experience",
  );
  await expect(bar.getByRole("link", { name: "View on site" })).toHaveAttribute(
    "href",
    "/experience/kestrel-labs",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toHaveCount(0);
  const basics = page.getByTestId("experience-mobile-basics");
  const summary = page.getByTestId("experience-mobile-summary");
  const actionBar = page.locator(
    '[data-testid="experience-mobile-action-bar"] [data-slot="mobile-action-bar"]',
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    // Dirty, as drawn ("Unsaved changes"); Discard below leaves the form clean before the next theme reload.
    await basics.getByLabel("Role", { exact: true }).fill("Staff Engineer");
    await expectMatchesFigma(
      bar.getByRole("link", { name: "View on site" }),
      ef.appBarAction,
      theme,
    );
    await expectMatchesFigma(page.getByTestId("experience-mobile-status"), ef.status, theme);
    await expectMatchesFigma(
      page.getByTestId("experience-mobile-status").locator("span").last(),
      ef.statusText,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-mobile-label"]').first(),
      ef.label,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-mobile-label"] h2').first(),
      ef.labelText,
      theme,
    );
    await expectMatchesFigma(basics, ef.basics, theme);
    await expectMatchesFigma(basics.locator('[data-slot="input-field"]').first(), ef.field, theme);
    await expectMatchesFigma(
      basics.locator('[data-slot="experience-mobile-dates"]'),
      ef.dates,
      theme,
    );
    await expectMatchesFigma(
      basics.locator('[data-slot="experience-mobile-dates"] [data-slot="input-field"]').first(),
      ef.dateField,
      theme,
    );
    await expectMatchesFigma(
      basics.locator('[data-slot="experience-mobile-toggle"]'),
      ef.toggle,
      theme,
    );
    // Height left out: the textarea grows with the text (Figma clips this card at the action bar).
    await expectMatchesFigma(
      summary,
      {
        width: ef.summary.width,
        padding: ef.summary.padding,
        radius: ef.summary.radius,
        border: ef.summary.border,
        background: ef.summary.background,
      },
      theme,
    );
    await expectMatchesFigma(actionBar, ef.actionBar, theme);
    await actionBar.getByRole("button", { name: "Discard" }).click();
    await expect(actionBar).toContainText("All changes saved");
  }
  await applyTheme(page, light);
  await ready(page);
  await basics.getByLabel("Role", { exact: true }).fill("Staff Engineer");
  // Figma draws the fields unfocused.
  await basics.getByLabel("Role", { exact: true }).evaluate((el: HTMLElement) => el.blur());
  await expectScreenshotMatchesFigma(basics, "experience-mobile-basics", {
    // The switch has its own baseline (design-system switch); calendar-03 is two-tone in Figma (Task 4 note).
    maskElements: [
      basics.locator('[data-slot="switch"]').first(),
      basics.getByLabel("Start").locator("xpath=preceding-sibling::span"),
      basics.getByLabel("End").locator("xpath=preceding-sibling::span"),
    ],
    cornerCap: CARD_CORNERS,
  });
  // The Figma frame clips the Summary card at the action bar (`109:5039` is exported 183 of its 190 px), so the
  // card is compared by the strict layer only.
  await expectScreenshotMatchesFigma(actionBar, "experience-mobile-action-bar", {
    // The Discard link (OD-92) is not drawn in Figma.
    maskElements: [actionBar.getByRole("button", { name: "Discard" })],
    // Measured 311: the export keeps the phone frame's 28px rounded bottom corners (the docked bar is square).
    extraBudget: 320,
  });
  await context.close();
});

test("[EXP-052] the stacked remaining cards stay usable at 390 and the action bar saves the draft", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await ready(page);
  await expect(page.getByTestId("experience-content-card")).toBeVisible();
  await expect(page.getByTestId("experience-sharing-card")).toBeVisible();
  await expect(page.getByTestId("experience-gallery-card")).toBeHidden();
  await expect(page.getByText("we’ll email you a link")).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await expectTarget44(page.getByRole("link", { name: "View on site" }), "app bar eye");
  await expectTarget44(
    page
      .getByTestId("experience-mobile-basics")
      .getByRole("switch", { name: "I currently work here" }),
    "current switch",
  );
  const basics = page.getByTestId("experience-mobile-basics");
  await basics.getByLabel("Role", { exact: true }).fill("Staff Engineer");
  const bar = page.getByTestId("experience-mobile-action-bar");
  await expect(bar).toContainText("Unsaved changes · 1 field");
  await expectTarget44(bar.getByRole("button", { name: "Save draft" }), "Save draft");
  await expectTarget44(bar.getByRole("button", { name: "Publish" }), "Publish");
  await expectTarget44(bar.getByRole("button", { name: "Discard" }), "Discard");
  const save = page.waitForRequest((r) =>
    r.url().endsWith(`/api/admin/experience/${ids[0]}/draft`),
  );
  await bar.getByRole("button", { name: "Save draft" }).click();
  expect(((await save).postDataJSON() as { experience: { role: string } }).experience.role).toBe(
    "Staff Engineer",
  );
  await expect(page.getByText("Draft saved")).toBeVisible();
  await context.close();
});

test("[EXP-052] the eye button is disabled for a draft", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[2]}`);
  await ready(page);
  await expect(page.getByRole("button", { name: "View on site" })).toBeDisabled();
  await expect(page.getByTestId("experience-mobile-status")).toContainText(
    "Draft · never published",
  );
  await context.close();
});

test("[EXP-053] the mobile gallery matches Figma 2062:13710 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const gallery = page.getByTestId("experience-mobile-gallery");
  const card = gallery.locator('[data-slot="experience-mobile-gallery-card"]');
  const add = gallery.locator('[data-slot="experience-mobile-gallery-add"]');
  const tiles = gallery.getByTestId("gallery-item");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expect(gallery.getByText(/Gallery\s+·\s+5 \/ 20/)).toBeVisible();
    await expectMatchesFigma(card, gf.card, theme);
    await expectMatchesFigma(add, gf.add, theme);
    await expectMatchesFigma(add.locator("span").first(), gf.addIcon, theme);
    await expectMatchesFigma(tiles.nth(1), gf.item, theme);
    await expectMatchesFigma(
      tiles.nth(1).locator('[data-slot="gallery-item-thumb"]'),
      gf.thumb,
      theme,
    );
    await expectMatchesFigma(
      tiles.nth(1).locator('[data-slot="gallery-item-caption"]'),
      gf.caption,
      theme,
    );
    // Columns 12 apart, rows 14 apart (`154:229`).
    const [a, b, c] = await Promise.all([0, 1, 2].map((i) => tiles.nth(i).boundingBox()));
    expect(Math.round(b!.x - (a!.x + a!.width))).toBe(12);
    expect(Math.round(c!.y - (a!.y + a!.height))).toBe(14);

    // Long-press photo 3 and hold: the drop placeholder takes its slot and the lifted tile follows the pointer.
    const thumb = tiles.nth(2).locator('[data-slot="gallery-item-open"]');
    await thumb.scrollIntoViewIfNeeded();
    const box = (await thumb.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.move(box.x + 58, box.y + 53, { steps: 4 });
    const drop = gallery.locator('[data-slot="experience-gallery-drop"]');
    const lifted = gallery.locator(
      '[data-slot="experience-gallery-lifted"] [data-slot="gallery-item"]',
    );
    await expect(drop).toHaveText("Drop here");
    await expectMatchesFigma(drop, gf.drop, theme);
    const a500 = await accent500(page);
    const dropBorder = await drop.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderTopStyle, s.borderTopColor];
    });
    // The class sets Figma's 1.5px; Chrome snaps border widths to device pixels (1px at 1x, 1.5px at 2x).
    expect(dropBorder).toEqual(["1px", "dashed", a500]);
    await expect(drop).toHaveClass(/border-\[1\.5px\]/);
    const ring = await lifted.locator('[data-slot="gallery-item-thumb"]').evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderTopColor];
    });
    expect(ring).toEqual(["2px", a500]);
    expect(await lifted.evaluate((el) => getComputedStyle(el).rotate)).toBe("none");
    expect((await lifted.boundingBox())!.width).toBeCloseTo(155, 0);
    if (theme === light) {
      // The lifted tile overlaps its slot (as drawn); hide it while the placeholder alone is captured.
      const liftedWrap = gallery.locator('[data-slot="experience-gallery-lifted"]');
      await liftedWrap.evaluate((el: HTMLElement) => (el.style.visibility = "hidden"));
      await expectScreenshotMatchesFigma(drop, "experience-mobile-gallery-drop", {
        // Measured 279 along the edges: Chrome draws the 1.5px dashed `accent-500` border 1px wide at 1x with its own
        // dash pattern (width, style and colour are strict above).
        extraBudget: 290,
      });
      await liftedWrap.evaluate((el: HTMLElement) => (el.style.visibility = ""));
      await expectScreenshotMatchesFigma(lifted, "experience-mobile-gallery-dragging", {
        maskImages: true,
        iconBudget: 20,
      });
    }
    await page.mouse.up();
  }
  await applyTheme(page, light);
  await ready(page);
  // The docked action bar is fixed over the bottom of the screen: keep it off the captured tiles.
  await page.addStyleTag({
    content: '[data-testid="experience-mobile-action-bar"] { visibility: hidden !important; }',
  });
  await add.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expectScreenshotMatchesFigma(add, "experience-mobile-gallery-add", {
    // Measured 228 outside the corners: Chrome's dash pattern of the 1px dashed `border-strong` differs from Figma's
    // (box, radius, colour strict above); plus the 20px upload-04.
    extraBudget: 240,
    iconBudget: 20,
  });
  await expectScreenshotMatchesFigma(tiles.nth(1), "experience-mobile-gallery-item", {
    maskImages: true,
  });
  await context.close();
});

test("[EXP-053] Add photos takes several images, refuses an oversize one, and tiles are 44px targets", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await ready(page);
  const gallery = page.getByTestId("experience-mobile-gallery");
  const input = gallery.getByLabel("Add photos", { exact: true });
  await expect(input).toHaveAttribute("accept", "image/*");
  await expect(input).toHaveAttribute("multiple", "");
  await expectTarget44(
    gallery.locator('[data-slot="experience-mobile-gallery-add"]'),
    "Add photos",
  );
  await expectTarget44(gallery.getByRole("button", { name: "Actions for photo 2" }), "photo 2");
  await input.setInputFiles({
    name: "big.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(6 * 1024 * 1024, 1),
  });
  await expect(gallery.getByTestId("gallery-item-error")).toContainText("Upload failed · 6.0 MB");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[EXP-053] a photo's actions make it the cover", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await ready(page);
  const gallery = page.getByTestId("experience-mobile-gallery");
  await gallery.getByRole("button", { name: "Actions for photo 4" }).click();
  await page
    .getByRole("dialog", { name: "Photo 4" })
    .getByRole("button", { name: "Make cover" })
    .click();
  await expect(gallery.getByTestId("gallery-item").first()).toHaveAccessibleName(
    "Photo 1 of 5, Pair programming",
  );
  await expect(page.getByTestId("experience-mobile-action-bar")).toContainText("Unsaved changes");
  await context.close();
});

test("[EXP-053] touch (emulated): tapping a tile's corners opens its actions only; the sheet edits the caption", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`, { touch: true });
  await ready(page);
  const gallery = page.getByTestId("experience-mobile-gallery");
  const tiles = gallery.getByTestId("gallery-item");
  // No hidden hover buttons (Replace, Delete, the drag handle) and no 34px caption input on a phone.
  await expect(
    gallery.getByRole("button", { name: /^(Replace|Delete|Reorder) photo/ }),
  ).toHaveCount(0);
  await expect(tiles.first().getByRole("textbox")).toHaveCount(0);
  const thumb = tiles.nth(1).locator('[data-slot="gallery-item-thumb"]');
  await thumb.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = (await thumb.boundingBox())!;
  // Where Replace / Delete (top-right) and the handle (bottom-left) were drawn on hover.
  for (const [x, y] of [
    [box.x + box.width - 14, box.y + 14],
    [box.x + 14, box.y + box.height - 14],
  ] as const) {
    await page.touchscreen.tap(x, y);
    const sheet = page.getByRole("dialog", { name: "Photo 2" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(tiles).toHaveCount(5);
  }
  await expect(page.getByTestId("experience-mobile-action-bar")).not.toContainText(
    "Unsaved changes",
  );

  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const sheet = page.getByRole("dialog", { name: "Photo 2" });
  const caption = sheet.getByRole("textbox", { name: "Caption" });
  await expect(caption).not.toBeFocused();
  await expectTarget44(caption, "sheet caption field");
  for (const row of ["Make cover", "Replace", "Delete"]) {
    await expectTarget44(sheet.getByRole("button", { name: row }), `photo sheet ${row}`);
  }
  await caption.fill("Desk, second monitor");
  await page.keyboard.press("Escape");
  await expect(tiles.nth(1)).toHaveAccessibleName("Photo 2 of 5, Desk, second monitor");
  await context.close();
});

test("[EXP-053] touch (emulated): hold then drag moves a photo; a swipe over the grid scrolls and moves nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`, { touch: true });
  await ready(page);
  const gallery = page.getByTestId("experience-mobile-gallery");
  const tiles = gallery.getByTestId("gallery-item");
  const touch = await finger(page);
  await tiles.nth(2).evaluate((el) => el.scrollIntoView({ block: "center" }));

  const from = (await tiles.nth(2).boundingBox())!;
  const to = (await tiles.nth(0).boundingBox())!;
  const held = { x: from.x + 60, y: from.y + 60 };
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(gallery.locator('[data-slot="experience-gallery-drop"]')).toBeVisible();
  const top = await scrollTop(page);
  await touch.move(held, { x: to.x + 60, y: to.y + 60 }, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  await expect(tiles.first()).toHaveAccessibleName("Photo 1 of 5, Office");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // A swipe over the grid scrolls the page; nothing lifts and the order stays.
  const swipeFrom = (await tiles.nth(2).boundingBox())!;
  const start = { x: swipeFrom.x + 60, y: swipeFrom.y + 60 };
  const before = await scrollTop(page);
  await touch.down(start.x, start.y);
  await touch.move(start, { x: start.x, y: start.y - 250 }, 10);
  await touch.up();
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(before + 100);
  await expect(gallery.locator('[data-slot="experience-gallery-drop"]')).toHaveCount(0);
  await expect(tiles.first()).toHaveAccessibleName("Photo 1 of 5, Office");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("experience-mobile-action-bar")).toContainText("Unsaved changes");
  await context.close();
});

test("[EXP-085] axe is clean on the mobile list, the open sheet and the editor (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await axeClean(page, `list ${theme.mode}`);
    await cards(page)
      .first()
      .getByRole("button", { name: /^More actions/ })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await axeClean(page, `sheet ${theme.mode}`);
    await page.keyboard.press("Escape");
  }
  await context.close();
  // A fresh context: theme cookies set from a deeper path would shadow the list's.
  const editor = await openPage(browser, `/admin/experience/${ids[0]}`);
  for (const theme of themes) {
    await applyTheme(editor.page, theme);
    await ready(editor.page);
    await axeClean(editor.page, `editor ${theme.mode}`);
  }
  await editor.context.close();
});

test("[EXP-078] the mobile Content row matches Figma 108:4934 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/content");
  // The rows were written straight to the database: an unchanged reorder revalidates the cached count (as seo.spec).
  const list = (await (await context.request.get(`${prodOrigin}/api/admin/experience`)).json()) as {
    items: { id: string }[];
    orderVersion: number;
  };
  await context.request.put(`${prodOrigin}/api/admin/experience/order`, {
    headers: { origin: prodOrigin },
    data: { ids: list.items.map((i) => i.id), version: list.orderVersion },
  });
  await page.reload();
  const row = page.locator('[data-slot="content-row"]', { hasText: "Experience" });
  await expect(row).toContainText("2 roles · 1 current");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(row, "content-row-experience", {
    // Measured 95 for the 20px briefcase-01 and the 18px arrow-right-02 (8 + 2 x 44 = 96): glyph and anti-aliasing
    // differences of the two icons (the diff is confined to them; sizes are strict above).
    iconBudget: 44,
  });
  await context.close();
});
