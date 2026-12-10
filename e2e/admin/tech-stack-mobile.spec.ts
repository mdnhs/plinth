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
import { actionsSheetFigma as asf } from "../../src/features/experience/components/admin/mobile-experience.figma";
import {
  mobileGroupDialogFigma as gdf,
  mobileTechStackFigma as lf,
  mobileTechStackSheetFigma as sf,
  techStackContentRowFigma as cf,
} from "../../src/features/tech-stack/components/admin/mobile-tech-stack.figma";
import { techStackAdminFigma as af } from "../../src/features/tech-stack/components/admin/tech-stack-admin.figma";
import { technologyLogoVariants } from "../../src/features/tech-stack/schemas/tech-stack";
import { createDb, type Db } from "../../src/server/db/client";
import {
  siteSettings,
  techStackGroups,
  techStackSettings,
  technologies,
  user,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  ADMIN_DISPLAY,
  ADMIN_STACK,
  logoKey,
  logoOfKey,
  logoWebp,
} from "../fixtures/tech-stack/admin";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin Tech stack at 390x844 with touch (TEC-050, TEC-051, TEC-053, TEC-076 Content row, TEC-085 mobile), production
// server on the Neon test branch, the admin-drawn fixture (OD-176). Figma: only the Content row 108:4961 is drawn; the
// page is undrawn (OD-183) and strict against the nearest looks (97:2759 at 358, 108:5278, 116:809, 109:4927).
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

/** The fictional storage's public base, answered by `serveLogos` (as the desktop spec). */
const MEDIA_BASE = "https://e2e-media.example.test";

const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const onlyMobile = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "mobile-390", "runs on mobile-390");

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const themes = [light, dark];

const groupIds = new Map<string, string>();
const techIds = new Map<string, string>();

async function setStorage(target: Db, configured: boolean) {
  await target
    .update(siteSettings)
    .set(
      configured
        ? {
            storageAccountId: "e2e-account",
            storageBucket: "e2e-bucket",
            storageAccessKeyId: "e2e-key",
            storagePublicBaseUrl: MEDIA_BASE,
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

async function resetStack(target: Db) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(techStackGroups);
  await target.delete(techStackSettings);
  groupIds.clear();
  techIds.clear();
  for (const [gi, group] of ADMIN_STACK.entries()) {
    const [g] = await target
      .insert(techStackGroups)
      .values({ name: group.name, position: gi })
      .returning({ id: techStackGroups.id });
    groupIds.set(group.name, g!.id);
    for (const [ti, tech] of group.technologies.entries()) {
      const key = tech.logo ? logoKey(tech.logo) : null;
      const [t] = await target
        .insert(technologies)
        .values({
          groupId: g!.id,
          name: tech.name,
          monogram: "",
          logoKey: key,
          logoVariants: technologyLogoVariants(key),
          visible: true,
          position: ti,
        })
        .returning({ id: technologies.id });
      techIds.set(tech.name, t!.id);
    }
  }
  await target
    .insert(techStackSettings)
    .values({ id: 1, ...ADMIN_DISPLAY, groupsVersion: 1, version: 1 });
  await setStorage(target, true);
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

async function serveLogos(page: Page) {
  await page.route(`${MEDIA_BASE}/**`, async (route) => {
    const logo = logoOfKey(new URL(route.request().url()).pathname);
    if (!logo) return route.fulfill({ status: 404, body: "" });
    await route.fulfill({ body: await logoWebp(logo), contentType: "image/webp" });
  });
}

async function openPage(browser: Browser, path: string) {
  // The mobile-390 project's device: 390x844 with touch (as playwright.config.ts).
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await signIn(context);
  const page = await context.newPage();
  await serveLogos(page);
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

test.afterAll(async () => {
  if (db) {
    await db.delete(techStackGroups).catch(() => {});
    await db.delete(techStackSettings).catch(() => {});
    await setStorage(db, false).catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  onlyMobile(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetStack(db!);
});

const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const card = (page: Page, name: string) =>
  page.locator('[data-slot="tech-group-card"]').filter({
    has: page.locator('[data-slot="tech-group-name"]', { hasText: exactly(name) }),
  });
const tile = (page: Page, name: string) =>
  page.locator('[data-slot="tech-tile"]').filter({
    has: page.locator('[data-slot="tech-tile-label"]', { hasText: exactly(name) }),
  });
const tileNames = (page: Page, group: string) =>
  card(page, group).locator('[data-slot="tech-tile-label"]').allTextContents();
const groupNames = (page: Page) => page.locator('[data-slot="tech-group-name"]').allTextContents();
const sheet = (page: Page) => page.locator('[data-slot="tech-sheet"]');
const bar = (page: Page) => sheet(page).locator('[data-slot="mobile-action-bar"]');
const actionsSheet = (page: Page) => page.getByTestId("tech-group-actions-sheet");
const banner = (page: Page) => page.locator('[data-slot="tech-missing-banner"]');
const display = (page: Page) => page.locator('[data-slot="tech-display-card"]');
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });

/** The page has hydrated: the groups and the mobile app bar are on screen. */
async function ready(page: Page) {
  await expect(card(page, "Frontend")).toBeVisible();
  await expect(page.locator('[data-slot="mobile-app-bar"]')).toBeVisible();
}

async function openActions(page: Page, group: string) {
  await card(page, group)
    .getByRole("button", { name: `${group} actions` })
    .click();
  await expect(actionsSheet(page)).toBeVisible();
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
    const body = document.querySelector('[data-slot="tech-sheet-body"]');
    return {
      doc: doc.scrollWidth - doc.clientWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
      sheet: body ? body.scrollWidth - body.clientWidth : 0,
    };
  });
  expect(overflow).toEqual({ doc: 0, main: 0, sheet: 0 });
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

const centre = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function axeClean(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations, label).toEqual([]);
}

/** A write from a "second tab" (the admin API), so the open page holds a stale version. */
async function fromSecondTab(context: BrowserContext, path: string, data: unknown) {
  const res = await context.request.put(`${prodOrigin}/api/admin/tech-stack${path}`, {
    headers: { origin: prodOrigin },
    data,
  });
  expect(res.status(), await res.text()).toBe(200);
}

// ----- The list (TEC-050) -----

test("[TEC-050] the app bar is 'Tech stack' with Back to Content and +; no desktop header, handles or menu", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const appBar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(appBar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Tech stack");
  await expect(appBar.getByRole("link", { name: "Add technology" })).toHaveAttribute(
    "href",
    "/admin/stack?edit=new",
  );
  await expect(appBar.getByRole("link", { name: "Back" })).toHaveAttribute(
    "href",
    "/admin/content",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  // The page heading reaches assistive technology only; the desktop actions and handles are not shown.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tech stack");
  await expect(page.locator('[data-slot="tech-stack-actions"]')).toBeHidden();
  await expect(page.getByRole("button", { name: /^Reorder / })).toHaveCount(0);
  await expect(page.locator('[data-slot="tech-group-more"]').first()).toBeHidden();
  await expect(page.getByRole("button", { name: "Frontend actions" })).toHaveCount(1);
  expect(await groupNames(page)).toEqual(["Frontend", "Backend & data", "Tools", "AI"]);
  // The Display card comes after the groups.
  const groupsBottom = await page.locator('[data-slot="tech-stack-groups"]').boundingBox();
  const displayTop = await display(page).boundingBox();
  expect(displayTop!.y).toBeGreaterThan(groupsBottom!.y + groupsBottom!.height);
  await context.close();
});

test("[TEC-050] with no group the app bar + (Add technology) is a disabled button (OD-182)", async ({
  browser,
}) => {
  await db!.delete(techStackGroups);
  const { context, page } = await openPage(browser, "/admin/stack");
  await expect(page.getByText("No technologies yet")).toBeVisible();
  const appBar = page.locator('[data-slot="mobile-app-bar"]');
  // The page's override replaces the route link with a disabled button once it has hydrated.
  await expect(appBar.getByRole("button", { name: "Add technology" })).toBeDisabled();
  await expect(appBar.getByRole("link", { name: "Add technology" })).toHaveCount(0);
  await appBar.getByRole("button", { name: "Add technology" }).click({ force: true });
  await expect(page).toHaveURL(`${prodOrigin}/admin/stack`);
  await expect(sheet(page)).toBeHidden();
  await context.close();
});

test("[TEC-050] the compact banner, the group cards at 358 with three 104px tiles per row and the hint (strict Light/Dark, OD-183)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await expect(banner(page)).toContainText("3 technologies are missing a logo");
  const upload = banner(page).getByRole("button", { name: "Upload logos" });
  // Upload logos sits under the text, aligned with it.
  const text = (await banner(page)
    .locator('[data-slot="tech-missing-banner-text"]')
    .boundingBox())!;
  const uploadBox = (await upload.boundingBox())!;
  expect(uploadBox.y).toBeGreaterThanOrEqual(text.y + text.height);
  expect(Math.round(uploadBox.x)).toBe(Math.round(text.x));
  // Three tiles to a row: Frontend's 5 tiles + Add tile make two rows of three.
  const tops = await card(page, "Frontend")
    .locator('[data-slot="tech-group-grid"] > li')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(tops.length).toBe(6);
  expect(new Set(tops.slice(0, 3)).size).toBe(1);
  expect(new Set(tops.slice(3)).size).toBe(1);
  expect(tops[3]!).toBeGreaterThan(tops[0]!);
  const frontend = card(page, "Frontend");
  await expect(frontend.locator('[data-slot="tech-mobile-hint"]')).toHaveText(
    "Long-press a logo to reorder",
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      page.locator('[data-slot="mobile-app-bar"]').getByRole("link", { name: "Add technology" }),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(banner(page), lf.banner, theme);
    await expectMatchesFigma(
      banner(page).locator('[data-slot="tech-missing-banner-title"]'),
      af.bannerTitle,
      theme,
    );
    await expectMatchesFigma(
      banner(page).locator('[data-slot="tech-missing-banner-description"]'),
      af.bannerDescription,
      theme,
    );
    await expectMatchesFigma(upload, lf.bannerUpload, theme);
    await expectMatchesFigma(frontend, lf.card, theme);
    await expectMatchesFigma(
      frontend.locator('[data-slot="tech-group-header"]'),
      lf.cardHeader,
      theme,
    );
    await expectMatchesFigma(
      frontend.locator('[data-slot="tech-group-name"]'),
      af.groupName,
      theme,
    );
    await expectMatchesFigma(
      frontend.locator('[data-slot="tech-group-count"]'),
      af.groupCount,
      theme,
    );
    await expectMatchesFigma(
      frontend.locator('[data-slot="tech-group-more-mobile"]'),
      lf.more,
      theme,
    );
    await expectMatchesFigma(frontend.locator('[data-slot="tech-group-grid"]'), lf.grid, theme);
    await expectMatchesFigma(tile(page, "React"), { ...lf.tile, height: 122 }, theme);
    await expectMatchesFigma(
      tile(page, "Next.js"),
      { ...lf.tile, height: 122, border: af.missingTile.border },
      theme,
    );
    await expectMatchesFigma(tile(page, "GitHub"), { ...lf.tile, height: af.tile.height }, theme);
    await expectMatchesFigma(frontend.locator('[data-slot="tech-mobile-hint"]'), lf.hint, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="tech-add-group-mobile"]'),
      lf.addGroup,
      theme,
    );
    await expectMatchesFigma(display(page), lf.display, theme);
    await expectMatchesFigma(
      display(page).locator('[data-slot="tech-display-speed"] [data-slot="input-field"]'),
      lf.speedField,
      theme,
    );
  }
  await context.close();
});

test("[TEC-050] a group with one technology shows no hint", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await expect(
    card(page, "Backend & data").locator('[data-slot="tech-mobile-hint"]'),
  ).toBeVisible();
  await tile(page, "PostgreSQL").click();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete PostgreSQL?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(tile(page, "PostgreSQL")).toHaveCount(0);
  await expect(card(page, "Backend & data").locator('[data-slot="tech-mobile-hint"]')).toHaveCount(
    0,
  );
  await context.close();
});

test("[TEC-050] list targets are at least 44px and nothing scrolls sideways", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await expectTarget44(page.getByRole("link", { name: "Add technology" }), "app bar +");
  await expectTarget44(page.getByRole("link", { name: "Back" }), "app bar back");
  await expectTarget44(banner(page).getByRole("button", { name: "Upload logos" }), "Upload logos");
  await expectTarget44(page.getByRole("button", { name: "Frontend actions" }), "⋯");
  await expectTarget44(tile(page, "React"), "tile");
  await expectTarget44(
    page.getByRole("button", { name: "Add technology to Frontend" }),
    "Add tile",
  );
  await expectTarget44(page.getByRole("button", { name: "Add group" }), "Add group");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[TEC-050] touch (emulated): a long press lifts a tile and drags it without scrolling; a swipe scrolls and reorders nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.addStyleTag({ content: '[data-slot="tech-stack-page"] { padding-bottom: 1200px; }' });
  await card(page, "AI").evaluate((el) => el.scrollIntoView({ block: "center" }));
  const touch = await finger(page);
  const orders: string[][] = [];
  const aiOrder = `/api/admin/tech-stack/groups/${groupIds.get("AI")}/order`;
  page.on("request", (r) => {
    if (r.url().endsWith("/order") && r.method() === "PUT")
      orders.push((r.postDataJSON() as { ids: string[] }).ids);
  });
  const held = await centre(tile(page, "MCP"));
  const target = await centre(tile(page, "Claude"));
  const saved = page.waitForRequest((r) => r.url().endsWith(aiOrder) && r.method() === "PUT");
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(tile(page, "MCP")).toHaveAttribute("data-moving", "true");
  const top = await scrollTop(page);
  await touch.move(held, target, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  expect(((await saved).postDataJSON() as { ids: string[] }).ids).toEqual(
    ["MCP", "Claude", "OpenAI", "Gemini"].map((n) => techIds.get(n)),
  );
  await expect.poll(() => tileNames(page, "AI")).toEqual(["MCP", "Claude", "OpenAI", "Gemini"]);
  // The drop does not open the editor, and no context menu blocks the page.
  await expect(sheet(page)).toHaveCount(0);
  orders.length = 0;

  const start = await centre(tile(page, "Figma"));
  const before = await scrollTop(page);
  await touch.down(start.x, start.y);
  await touch.move(start, { x: start.x, y: start.y - 300 }, 10);
  await touch.up();
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(before + 100);
  await expect(page.locator('[data-slot="tech-tile"][data-moving]')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(orders).toEqual([]);
  await expect(sheet(page)).toHaveCount(0);
  // The drop's PUT was awaited as a request, not its answer: reload until the stored order is read back.
  await expect
    .poll(
      async () => {
        await page.reload();
        await ready(page);
        return tileNames(page, "AI");
      },
      { timeout: 30_000 },
    )
    .toEqual(["MCP", "Claude", "OpenAI", "Gemini"]);
  await context.close();
});

test("[TEC-050] a tap opens the tile's editor (no long press): the bottom sheet at ?edit=<id>", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "React").tap();
  await expect(page.getByRole("dialog", { name: "Edit technology" })).toBeVisible();
  await expect(sheet(page)).toHaveAttribute("data-layout", "bottom");
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe(techIds.get("React"));
  await expect(sheet(page).getByLabel("Name")).toHaveValue("React");
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(tile(page, "React")).toBeVisible();
  await context.close();
});

test("[TEC-050] keyboard reorder of the tiles (Alt+arrows) works at 390 with the live region", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const live = card(page, "AI").locator('[data-slot="tech-group-live-region"]');
  await tile(page, "Claude").focus();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(live).toHaveText("Claude is already first, position 1 of 4 in AI.");
  const order = page.waitForRequest((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("AI")}/order`),
  );
  await page.keyboard.press("Alt+ArrowRight");
  await expect(live).toHaveText("Claude, position 2 of 4 in AI");
  expect(((await order).postDataJSON() as { ids: string[] }).ids).toEqual(
    ["OpenAI", "Claude", "Gemini", "MCP"].map((n) => techIds.get(n)),
  );
  await expect(tile(page, "Claude")).toBeFocused();
  await context.close();
});

test("[TEC-050] + in the app bar opens a new technology in place; Close returns focus to +", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const navigations: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname === "/admin/stack" && (r.isNavigationRequest() || r.headers()["rsc"]))
      navigations.push(r.url());
  });
  await page.getByRole("link", { name: "Add technology" }).click();
  await expect(page.getByRole("dialog", { name: "Add technology" })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe("new");
  expect(navigations).toEqual([]);
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add technology" })).toBeFocused();
  await context.close();
});

// ----- Group actions sheet (TEC-050) -----

test("[TEC-050] ⋯ opens the actions sheet (the 108:5278 look, strict Light/Dark): title, count, the five rows", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await openActions(page, "Tools");
    const s = page.getByRole("dialog", { name: "Tools" });
    await expect(s).toHaveAccessibleDescription("3 items");
    await expect(s.getByRole("button")).toHaveText([
      "Rename",
      "Add technology",
      "Move up",
      "Move down",
      "Delete group",
    ]);
    await expectMatchesFigma(s, asf.content, theme);
    await expectMatchesFigma(s.locator('[data-slot="actions-sheet-grabber"]'), asf.grabber, theme);
    await expectMatchesFigma(s.locator('[data-slot="actions-sheet-handle"]'), asf.handle, theme);
    await expectMatchesFigma(s.locator('[data-slot="actions-sheet-header"]'), asf.header, theme);
    await expectMatchesFigma(s.locator('[data-slot="sheet-title"]'), asf.title, theme);
    await expectMatchesFigma(s.locator('[data-slot="sheet-description"]'), asf.subtitle, theme);
    await expectMatchesFigma(s.getByRole("button", { name: "Rename" }), asf.item, theme);
    await expectMatchesFigma(
      s.getByRole("button", { name: "Delete group" }),
      asf.destructive,
      theme,
    );
    await expectMatchesFigma(
      s.locator('[data-slot="actions-sheet-separator"]'),
      asf.separator,
      theme,
    );
    await page.keyboard.press("Escape");
    await expect(s).toBeHidden();
    await expect(page.getByRole("button", { name: "Tools actions" })).toBeFocused();
  }
  await context.close();
});

test("[TEC-050] Move up / Move down in the actions sheet save the group order; the ends are disabled", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await openActions(page, "Frontend");
  await expect(actionsSheet(page).getByRole("button", { name: "Move up" })).toBeDisabled();
  await expect(actionsSheet(page).getByRole("button", { name: "Move down" })).toBeEnabled();
  let res = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await actionsSheet(page).getByRole("button", { name: "Move down" }).click();
  expect((await res).status()).toBe(200);
  await expect(actionsSheet(page)).toBeHidden();
  await expect.poll(() => groupNames(page)).toEqual(["Backend & data", "Frontend", "Tools", "AI"]);
  await expect(page.getByRole("button", { name: "Frontend actions" })).toBeFocused();
  await openActions(page, "AI");
  await expect(actionsSheet(page).getByRole("button", { name: "Move down" })).toBeDisabled();
  res = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await actionsSheet(page).getByRole("button", { name: "Move up" }).click();
  expect((await res).status()).toBe(200);
  await expect.poll(() => groupNames(page)).toEqual(["Backend & data", "Frontend", "AI", "Tools"]);
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual(["Backend & data", "Frontend", "AI", "Tools"]);
  await context.close();
});

test("[TEC-050] a Move down against a stale group order answers 409: reverted, toasted and the page read again", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const ids = ["AI", "Frontend", "Backend & data", "Tools"].map((n) => groupIds.get(n)!);
  await fromSecondTab(context, "/groups/order", { ids, version: 1 });
  await openActions(page, "Tools");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await actionsSheet(page).getByRole("button", { name: "Move down" }).click();
  expect((await res).status()).toBe(409);
  await expect(page.getByText("The group order changed in another tab")).toBeVisible();
  await expect.poll(() => groupNames(page)).toEqual(["AI", "Frontend", "Backend & data", "Tools"]);
  // The reload took the current version: the next move saves.
  await openActions(page, "AI");
  const next = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await actionsSheet(page).getByRole("button", { name: "Move down" }).click();
  expect((await next).status()).toBe(200);
  await expect.poll(() => groupNames(page)).toEqual(["Frontend", "AI", "Backend & data", "Tools"]);
  await context.close();
});

test("[TEC-050] Add technology in the actions sheet opens the editor with that group preselected", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await openActions(page, "Tools");
  await actionsSheet(page).getByRole("button", { name: "Add technology" }).click();
  await expect(page.getByRole("dialog", { name: "Add technology" })).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("group"))
    .toBe(groupIds.get("Tools"));
  await expect(sheet(page).getByLabel("Group")).toHaveValue(groupIds.get("Tools")!);
  await context.close();
});

// ----- Editor (TEC-051) -----

test("[TEC-051] the bottom-sheet editor: grabber, header, single-column fields and the action bar (strict Light/Dark, OD-183)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  await expect(sheet(page)).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toHaveAttribute("data-layout", "bottom");
    await expectMatchesFigma(sheet(page), sf.content, theme);
    const box = (await sheet(page).boundingBox())!;
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 12, 390, 832]);
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-sheet-grabber"]'),
      sf.grabber,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-sheet-grabber"] > div'),
      sf.handle,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-sheet-header"]'),
      sf.header,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-sheet-title"]'),
      sf.title,
      theme,
    );
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-sheet-close"]'),
      sf.close,
      theme,
    );
    await expectMatchesFigma(sheet(page).locator('[data-slot="tech-sheet-body"]'), sf.body, theme);
    for (const field of ["name", "group", "logo", "initials"]) {
      const f = (await sheet(page).locator(`[data-slot="tech-field-${field}"]`).boundingBox())!;
      expect(Math.round(f.width), field).toBe(358);
    }
    await expectMatchesFigma(bar(page), sf.actionBar, theme);
    await expectMatchesFigma(
      bar(page).getByRole("button", { name: "Save changes" }),
      sf.save,
      theme,
    );
    await expectMatchesFigma(bar(page).getByRole("button", { name: "Delete" }), sf.delete, theme);
  }
  // The desktop footer is not shown in the bottom form.
  await expect(sheet(page).locator('[data-slot="tech-sheet-footer"]')).toHaveCount(0);
  await context.close();
});

test("[TEC-051] editor targets are 44px, nothing scrolls sideways, and Save from the action bar updates the tile", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await expect(sheet(page)).toBeVisible();
  await expectTarget44(sheet(page).getByRole("button", { name: "Close" }), "Close");
  await expectTarget44(bar(page).getByRole("button", { name: "Delete" }), "Delete link");
  await expectTarget44(bar(page).getByRole("button", { name: "Save changes" }), "Save changes");
  await expectTarget44(sheet(page).getByLabel("Name"), "Name");
  await expectTarget44(sheet(page).getByLabel("Group"), "Group");
  await expectTarget44(sheet(page).getByRole("switch", { name: "Show on site" }), "Show on site");
  await expectNoHorizontalOverflow(page);
  await sheet(page).getByLabel("Name").fill("GitHub Actions");
  await expect(bar(page)).toContainText("Unsaved changes · 1 field");
  await bar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(tile(page, "GitHub Actions")).toBeVisible();
  await page.reload();
  await ready(page);
  expect(await tileNames(page, "Tools")).toEqual(["Figma", "GitHub Actions", "VS Code"]);
  await context.close();
});

test("[TEC-051] a dirty sheet asks the leave dialog on Close and on Back; the Delete link deletes after the confirm", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await sheet(page).getByLabel("Initials").fill("GH");
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByLabel("Initials")).toHaveValue("GH");
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await tile(page, "VS Code").click();
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete VS Code?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(sheet(page)).toHaveCount(0);
  expect(await tileNames(page, "Tools")).toEqual(["Figma", "GitHub"]);
  await context.close();
});

test("[TEC-051] the focused field stays in view above the keyboard when it shrinks the viewport", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  const initials = sheet(page).getByLabel("Initials");
  await initials.focus();
  // The keyboard (Android `resizes-content`, emulated): the viewport of this test's own headless page shrinks.
  await page.setViewportSize({ width: 390, height: 420 });
  await expect
    .poll(async () => {
      const [field, body, footer] = await Promise.all([
        initials.boundingBox(),
        sheet(page).locator('[data-slot="tech-sheet-body"]').boundingBox(),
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
  await expect(initials).toBeFocused();
  await context.close();
});

// ----- Group dialogs and the Display card (TEC-053) -----

test("[TEC-053] the group dialogs open as bottom sheets with 44px buttons (strict Light/Dark, OD-183)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    for (const kind of ["add", "rename", "delete"] as const) {
      if (kind === "add") await page.getByRole("button", { name: "Add group" }).click();
      else {
        await openActions(page, "Tools");
        await actionsSheet(page)
          .getByRole("button", { name: kind === "rename" ? "Rename" : "Delete group" })
          .click();
      }
      const name = { add: "Add group", rename: "Rename group", delete: "Delete Tools?" }[kind];
      const dialog = page.getByRole("dialog", { name });
      await expect(dialog).toBeVisible();
      await dialog.focus();
      const box = (await dialog.boundingBox())!;
      expect([box.x, box.width, Math.round(box.y + box.height)], kind).toEqual([0, 390, 844]);
      await expectMatchesFigma(dialog, gdf.content, theme);
      await expectMatchesFigma(
        dialog.locator('[data-slot="tech-group-dialog-grabber"]'),
        gdf.handle,
        theme,
      );
      await expectMatchesFigma(dialog.getByRole("button", { name: "Cancel" }), gdf.button, theme);
      await expectTarget44(dialog.getByRole("button", { name: "Cancel" }), `${kind} Cancel`);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
  }
  await context.close();
});

test("[TEC-053] add and rename a group from the bottom sheets; the dialog's focus returns to the opener", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.getByRole("button", { name: "Add group" }).click();
  const add = page.getByRole("dialog", { name: "Add group" });
  await add.getByLabel("Group name").fill("Testing");
  await add.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByText("Group added")).toBeVisible();
  await expect.poll(() => groupNames(page)).toContain("Testing");
  await openActions(page, "Testing");
  await actionsSheet(page).getByRole("button", { name: "Rename" }).click();
  const rename = page.getByRole("dialog", { name: "Rename group" });
  await rename.getByLabel("Group name").fill("QA");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Group renamed")).toBeVisible();
  await expect(page.getByRole("button", { name: "QA actions" })).toBeFocused();
  await context.close();
});

test("[TEC-053] the Display card at 358 keeps 44px controls and saves at once", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  for (const name of ["Auto-scroll", "Show names", "Grayscale until hover"]) {
    await expectTarget44(display(page).getByRole("switch", { name }), name);
  }
  await expectTarget44(display(page).getByLabel("Scroll speed"), "Scroll speed");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/settings"));
  await display(page).getByRole("switch", { name: "Grayscale until hover" }).click();
  expect((await saved).status()).toBe(200);
  await expectNoHorizontalOverflow(page);
  await context.close();
});

// ----- Accessibility (TEC-085 at 390) -----

test("[TEC-085] at 390 axe is clean on the list, the editor (new and edit), the actions sheet and the dialogs (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/stack`);
    await ready(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await axeClean(page, `list ${theme.mode}`);
    await page.getByRole("link", { name: "Add technology" }).click();
    await expect(page.getByRole("dialog", { name: "Add technology" })).toBeVisible();
    await axeClean(page, `new editor ${theme.mode}`);
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await tile(page, "GitHub").click();
    await expect(sheet(page)).toBeVisible();
    await axeClean(page, `editor ${theme.mode}`);
    await bar(page).getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete GitHub?" });
    await expect(confirm).toBeVisible();
    await axeClean(page, `technology delete dialog ${theme.mode}`);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await sheet(page).getByLabel("Initials").fill("GH");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await axeClean(page, `leave dialog ${theme.mode}`);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await openActions(page, "Tools");
    await axeClean(page, `actions sheet ${theme.mode}`);
    await actionsSheet(page).getByRole("button", { name: "Rename" }).click();
    await expect(page.getByRole("dialog", { name: "Rename group" })).toBeVisible();
    await axeClean(page, `group dialog ${theme.mode}`);
    await page.keyboard.press("Escape");
    await openActions(page, "Tools");
    await actionsSheet(page).getByRole("button", { name: "Delete group" }).click();
    await expect(page.getByRole("dialog", { name: "Delete Tools?" })).toBeVisible();
    await axeClean(page, `group delete dialog ${theme.mode}`);
    await page.keyboard.press("Escape");
  }
  await context.close();
});

// ----- Content row (TEC-076) -----

test("[TEC-076] the mobile Content row reads '3 logos missing' with the count 14 and matches Figma 108:4961 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/content");
  // The rows were written straight to the database: an unchanged group order save revalidates the cached count.
  await fromSecondTab(context, "/groups/order", {
    ids: ADMIN_STACK.map((g) => groupIds.get(g.name)!),
    version: 1,
  });
  await page.reload();
  const row = page.locator('[data-slot="content-row"]', { hasText: "Tech stack" });
  await expect(row).toContainText("3 logos missing");
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("14");
  await expect(row).toHaveAttribute("href", "/admin/stack");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-summary"]'), cf.summary, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await applyTheme(page, light);
  await expect(row).toBeVisible();
  await expectScreenshotMatchesFigma(row, "content-row-tech-stack", { iconBudget: 44 });
  await context.close();
});
