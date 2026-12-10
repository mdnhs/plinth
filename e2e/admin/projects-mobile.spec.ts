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
import { mobileGalleryFigma as gf } from "../../src/features/experience/components/admin/mobile-experience.figma";
import {
  mobileProjectEditFigma as ef,
  mobileProjectListFigma as lf,
  mobileProjectSheetFigma as sf,
  projectContentRowFigma as cf,
} from "../../src/features/projects/components/admin/mobile-projects.figma";
import { createDb, type Db } from "../../src/server/db/client";
import {
  project,
  projectOrder,
  projectSlugRedirect,
  siteSettings,
  user,
  type ProjectSnapshotRow,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import type { RichTextDoc } from "../../src/shared/lib/rich-text/types";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// Admin mobile at 390x844 with touch (PRJ-050..PRJ-052, PRJ-085 mobile, PRJ-079 Content row), production server on
// the Neon test branch. Figma: 109:5057 (filter 116:5460, cards 109:5113 and 109:5128), 108:4943. The actions sheet
// and the editor are not drawn (OD-144): strict against the Experience looks (108:5278, 109:4940, 2062:13710).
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

function key(n: number, suffix: string) {
  return `uploads/2026/e2e00000-0000-4000-8000-${String(n).padStart(12, "0")}${suffix}.webp`;
}

function cover(n: number) {
  return {
    coverKey: key(n, "-w1600"),
    coverVariants: [
      { key: key(n, "-w480"), width: 480, height: 320 },
      { key: key(n, "-w1600"), width: 1600, height: 1067 },
    ],
  };
}

function photo(n: number, caption: string) {
  return {
    id: `e2e-photo-${n}`,
    key: key(100 + n, "-w1600"),
    variants: [
      { key: key(100 + n, "-w480"), width: 480, height: 320 },
      { key: key(100 + n, "-w1600"), width: 1600, height: 1067 },
    ],
    width: 1600,
    height: 1067,
    caption,
  };
}

const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] } as RichTextDoc;

type Seed = ProjectSnapshotRow & { status: "published" | "draft"; updatedAt: Date };

/** The cards of `109:5057`: the failing draft first, then Skyvoya, Tripwell, Canvasly (and Basketly: All · 5). */
function figmaProjects(): Seed[] {
  const base = {
    category: "Client project",
    repoUrl: null,
    featured: false,
    impact: "",
    details: emptyDoc,
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showCaseStudy: true,
    role: "Frontend Lead",
    stack: [],
    coverPattern: null,
  };
  const live = (n: number, slug: string, name: string, host: string): Seed => ({
    ...base,
    ...cover(n),
    slug,
    name,
    year: 2024,
    liveUrl: `https://${host}`,
    summary: `${name} summary.`,
    status: "published",
    updatedAt: new Date(Date.now() - n * DAY),
  });
  return [
    {
      ...base,
      coverKey: null,
      coverVariants: [],
      slug: "mobile-app-new",
      name: "Mobile app (new)",
      year: 2026,
      liveUrl: null,
      summary: "",
      status: "draft",
      updatedAt: new Date(Date.now() - 10_000),
    },
    {
      ...live(1, "skyvoya", "Skyvoya", "skyvoya.app"),
      featured: true,
      year: 2025,
      summary:
        "An accessible, high-performance airline booking website built with Next.js and Tailwind CSS.",
      gallery: [1, 2, 3, 4].map((n) => photo(n, n <= 2 ? `Screen ${n}` : "")),
    },
    live(2, "tripwell", "Tripwell", "tripwell.travel"),
    live(3, "canvasly", "Canvasly", "canvasly.app"),
    live(4, "basketly", "Basketly", "cms.basketly.shop"),
  ];
}

async function resetProjects(target: Db) {
  await seed(target);
  await target.delete(projectSlugRedirect);
  await target.delete(project);
  await target.delete(projectOrder);
  ids.length = 0;
  for (const [position, row] of figmaProjects().entries()) {
    const { status, updatedAt, ...snapshot } = row;
    const [inserted] = await target
      .insert(project)
      .values({
        ...snapshot,
        status,
        position,
        publishedAt: status === "published" ? updatedAt : null,
        updatedAt,
        detailsText: "",
      })
      .returning({ id: project.id });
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

/** The page has hydrated after a (theme) reload: the mobile layout is on screen. */
async function ready(page: Page) {
  if (/\/admin\/projects\/./.test(new URL(page.url()).pathname)) {
    await expect(page.getByTestId("project-mobile-basics")).toBeVisible();
    await expect(page.locator('[data-slot="rich-text-document"]')).toBeVisible();
  } else {
    await expect(page.getByTestId("project-mobile-card").first()).toBeVisible();
  }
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
    // Delete through the API so the cached public reads (tag `projects`, nav count, hero stat) are revalidated.
    await db.delete(projectSlugRedirect).catch(() => {});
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
    const list = await request.get(`${prodOrigin}/api/admin/projects`).catch(() => null);
    const items = list?.ok()
      ? ((await list.json()).items as { id: string; version: number }[])
      : [];
    for (const item of items) {
      await request
        .delete(`${prodOrigin}/api/admin/projects/${item.id}`, {
          headers: { origin: prodOrigin },
          data: { version: item.version },
        })
        .catch(() => {});
    }
    await request.dispose();
  }
  if (db) {
    await db.delete(project).catch(() => {});
    await db.delete(projectOrder).catch(() => {});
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
  await resetProjects(db!);
});

const cards = (page: Page) => page.getByTestId("project-mobile-card");
const moreOf = (page: Page, name: string) =>
  page.getByRole("button", { name: `More actions for ${name}` });

test("[PRJ-050] the mobile list matches Figma 109:5057 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await expect(cards(page)).toHaveCount(5);
  const bar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(bar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Projects");
  await expect(bar.getByRole("link", { name: "Add project" })).toHaveAttribute(
    "href",
    "/admin/projects/new",
  );
  await expect(bar.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/content");
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Filter projects" })).toHaveText(
    /All · 5\s*Published · 4\s*Drafts · 1/,
  );
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  const draft = cards(page).nth(0);
  const sky = cards(page).nth(1);
  await expect(draft).toContainText("Missing cover image and description");
  await expect(sky).toContainText("skyvoya.app");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      bar.getByRole("link", { name: "Add project" }),
      lf.appBarAction,
      theme,
    );
    await expectMatchesFigma(
      page.getByRole("radiogroup", { name: "Filter projects" }),
      lf.filter,
      theme,
    );
    await expectMatchesFigma(sky, lf.card, theme);
    await expectMatchesFigma(draft, lf.warningCard, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-mobile-thumb"]'), lf.thumb, theme);
    await expectMatchesFigma(
      draft.locator('[data-slot="project-mobile-thumb"]'),
      lf.emptyThumb,
      theme,
    );
    await expectMatchesFigma(
      sky.locator('[data-slot="project-mobile-card-stack"]'),
      lf.stack,
      theme,
    );
    await expectMatchesFigma(sky.locator('[data-slot="project-mobile-card-link"]'), lf.name, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-mobile-card-host"]'), lf.host, theme);
    await expectMatchesFigma(
      draft.locator('[data-slot="project-mobile-card-warning"]'),
      lf.warning,
      theme,
    );
    await expectMatchesFigma(sky.locator('[data-slot="project-mobile-card-more"]'), lf.more, theme);
    await expectMatchesFigma(page.locator('[data-slot="project-mobile-hint"]'), lf.hint, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="project-mobile-filter"]'),
    "projects-mobile-filter",
  );
  await expectScreenshotMatchesFigma(draft, "projects-mobile-card-draft", {
    // The Status badge follows its label width (Chrome sets "Draft" 1px narrower); it has its own design-system
    // baseline. The empty tile's 22px image-01 is masked (Figma draws it half a pixel lower; glyph, size and tile are
    // strict through `lf.emptyThumb`), so only the ⋯ icon needs the default-sized budget (Task 5 review M1).
    maskElements: [
      draft.locator('[data-slot="status-badge"]'),
      draft.locator('[data-slot="project-mobile-thumb"][data-empty] svg'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 20,
  });
  await expectScreenshotMatchesFigma(sky, "projects-mobile-card", {
    // Figma's thumbnail is a gradient placeholder; ours is the cover image (box and radius strict above).
    maskImages: true,
    maskElements: [sky.locator('[data-slot="status-badge"]')],
    cornerCap: CARD_CORNERS,
    iconBudget: 20,
  });
  await context.close();
});

test("[PRJ-050] list targets are at least 44px and nothing scrolls sideways", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  const sky = cards(page).nth(1);
  await expectTarget44(sky.getByRole("button", { name: "Reorder Skyvoya" }), "reorder handle");
  await expectTarget44(moreOf(page, "Skyvoya"), "more button");
  for (const name of [/^All · /, /^Published · /, /^Drafts · /]) {
    await expectTarget44(page.getByRole("radio", { name }), `filter ${name.source}`);
  }
  await moreOf(page, "Skyvoya").click();
  const sheet = page.getByRole("dialog", { name: "Skyvoya" });
  for (const name of ["Edit", "View on site", "Duplicate", "Move to drafts", "Delete"]) {
    const row = sheet.getByRole("link", { name }).or(sheet.getByRole("button", { name }));
    await expectTarget44(row, `sheet row ${name}`);
  }
  await page.keyboard.press("Escape");
  await expectTarget44(page.getByRole("link", { name: "Add project" }), "app bar +");
  await expectTarget44(page.getByRole("link", { name: "Back" }), "app bar back");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[PRJ-050] a long press drags a card to a new position and saves the order", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  const from = (await cards(page).nth(3).boundingBox())!;
  const to = (await cards(page).nth(1).boundingBox())!;
  const order = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/projects/order") && r.request().method() === "PUT",
  );
  await page.mouse.move(from.x + 200, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await expect(cards(page).nth(3)).toHaveAttribute("data-moving", "true");
  await page.mouse.move(to.x + 200, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  const saved = await order;
  expect(saved.ok()).toBe(true);
  const body = saved.request().postDataJSON() as { ids: string[] };
  expect(body.ids).toEqual([ids[0], ids[3], ids[1], ids[2], ids[4]]);
  await expect(cards(page).nth(1)).toContainText("Canvasly");
  expect(new URL(page.url()).pathname).toBe("/admin/projects");
  await page.reload();
  await ready(page);
  await expect(cards(page).nth(1)).toContainText("Canvasly");
  await context.close();
});

test("[PRJ-050] touch (emulated): hold then drag reorders and saves; a swipe scrolls and reorders nothing", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  await page.addStyleTag({
    content: '[data-testid="project-mobile-list"] { padding-bottom: 1200px; }',
  });
  const touch = await finger(page);
  const orders: string[][] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/projects/order") && r.method() === "PUT")
      orders.push((r.postDataJSON() as { ids: string[] }).ids);
  });

  const from = (await cards(page).nth(2).boundingBox())!;
  const to = (await cards(page).nth(0).boundingBox())!;
  const held = { x: from.x + 150, y: from.y + from.height / 2 };
  const saved = page.waitForRequest(
    (r) => r.url().endsWith("/api/admin/projects/order") && r.method() === "PUT",
  );
  await touch.down(held.x, held.y);
  await page.waitForTimeout(700);
  await expect(cards(page).nth(2)).toHaveAttribute("data-moving", "true");
  const top = await scrollTop(page);
  await touch.move(held, { x: held.x, y: to.y + to.height / 2 }, 14);
  expect(await scrollTop(page)).toBe(top);
  await touch.up();
  expect(((await saved).postDataJSON() as { ids: string[] }).ids).toEqual([
    ids[2],
    ids[0],
    ids[1],
    ids[3],
    ids[4],
  ]);
  await expect(cards(page).first()).toContainText("Tripwell");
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
  expect(new URL(page.url()).pathname).toBe("/admin/projects");
  await context.close();
});

test("[PRJ-050] keyboard reorder from a card's thumbnail handle saves the order", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  const handle = page.getByRole("button", { name: "Reorder Skyvoya" });
  await handle.focus();
  const order = page.waitForRequest((r) => r.url().endsWith("/api/admin/projects/order"));
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  expect(((await order).postDataJSON() as { ids: string[] }).ids).toEqual([
    ids[0],
    ids[2],
    ids[1],
    ids[3],
    ids[4],
  ]);
  await expect(page.getByText(/Dropped Skyvoya, position 3 of 5/)).toBeAttached();
  await context.close();
});

test("[PRJ-050] the long-press hint shows only while reordering is on; a desktop ?q= is ignored on mobile", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects?tab=published");
  await ready(page);
  await expect(cards(page)).toHaveCount(4);
  await expect(page.getByText("Long-press a card to reorder")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reorder Skyvoya" })).toBeDisabled();
  await page.goto(`${prodOrigin}/admin/projects?q=tripwell`);
  await ready(page);
  await expect(cards(page)).toHaveCount(5);
  await expect(page.getByText("Long-press a card to reorder")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reorder Skyvoya" })).toBeEnabled();
  await context.close();
});

test("[PRJ-051] the actions sheet matches the Experience sheet 108:5278 (OD-144, strict Light/Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await moreOf(page, "Skyvoya").click();
    const sheet = page.getByRole("dialog", { name: "Skyvoya" });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-slot="sheet-description"]')).toHaveText(
      "skyvoya.app · Published",
    );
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
  await context.close();
});

test("[PRJ-051] the open sheet holds focus, hides the list behind it and returns focus to ⋯ on Escape", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  const trigger = moreOf(page, "Skyvoya");
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Skyvoya" });
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  // The page behind is out of the accessibility tree while the sheet is open (Task 5 review M2).
  await expect(moreOf(page, "Tripwell")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(moreOf(page, "Tripwell")).toHaveCount(1);
  await context.close();
});

test("[PRJ-051] the sheet follows the row-menu rules: draft rows, duplicate, move to drafts and confirmed delete", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  await moreOf(page, "Mobile app (new)").click();
  let sheet = page.getByRole("dialog", { name: "Mobile app (new)" });
  await expect(sheet.locator('[data-slot="sheet-description"]')).toHaveText("Draft");
  await expect(sheet.getByRole("button", { name: "Move to drafts" })).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "View on site" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText("Project duplicated")).toBeVisible();
  await expect(cards(page)).toHaveCount(6);

  await moreOf(page, "Tripwell").click();
  sheet = page.getByRole("dialog", { name: "Tripwell" });
  await sheet.getByRole("button", { name: "Move to drafts" }).click();
  await expect(page.getByText("Moved to drafts")).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Drafts · / })).toHaveText("Drafts · 3");

  await moreOf(page, "Skyvoya").click();
  sheet = page.getByRole("dialog", { name: "Skyvoya" });
  await expect(sheet.getByRole("link", { name: "Edit" })).toHaveAttribute(
    "href",
    `/admin/projects/${ids[1]}`,
  );
  await sheet.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this project?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  await expect(cards(page)).toHaveCount(5);
  await expect(page.getByTestId("project-mobile-list").getByText("Skyvoya")).toHaveCount(0);
  await context.close();
});

test("[PRJ-052] the mobile editor matches the Experience edit look 109:4940 (OD-144, strict Light/Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/projects/${ids[1]}`);
  await ready(page);
  const bar = page.locator('[data-slot="mobile-app-bar"]');
  await expect(bar.locator('[data-slot="mobile-app-bar-title"]')).toHaveText("Edit project");
  await expect(bar.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/admin/projects");
  await expect(bar.getByRole("link", { name: "View on site" })).toHaveAttribute(
    "href",
    "/projects/skyvoya",
  );
  await expect(page.getByRole("navigation", { name: "Mobile admin" })).toHaveCount(0);
  const basics = page.getByTestId("project-mobile-basics");
  const summary = page.getByTestId("project-mobile-summary");
  const actionBar = page.locator(
    '[data-testid="project-mobile-action-bar"] [data-slot="mobile-action-bar"]',
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await basics.getByLabel("Your role", { exact: true }).fill("Staff Engineer");
    await expectMatchesFigma(
      bar.getByRole("link", { name: "View on site" }),
      ef.appBarAction,
      theme,
    );
    await expectMatchesFigma(page.getByTestId("project-mobile-status"), ef.status, theme);
    await expectMatchesFigma(
      page.getByTestId("project-mobile-status").locator("span").last(),
      ef.statusText,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="project-mobile-label"]').first(),
      ef.label,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="project-mobile-label"] h2').first(),
      ef.labelText,
      theme,
    );
    await expectMatchesFigma(basics, ef.basics, theme);
    await expectMatchesFigma(basics.locator('[data-slot="input-field"]').first(), ef.field, theme);
    await expectMatchesFigma(summary, ef.summary, theme);
    await expectMatchesFigma(actionBar, ef.actionBar, theme);
    await expectMatchesFigma(
      page
        .getByTestId("project-mobile-gallery")
        .locator('[data-slot="project-mobile-gallery-card"]'),
      gf.card,
      theme,
    );
    await actionBar.getByRole("button", { name: "Discard" }).click();
    await expect(actionBar).toContainText("All changes saved");
  }
  await context.close();
});

test("[PRJ-052] the stacked cards stay usable at 390 and the action bar saves the draft", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/projects/${ids[1]}`);
  await ready(page);
  await expect(page.getByTestId("project-content-card")).toBeVisible();
  await expect(page.getByTestId("project-sharing-card")).toBeVisible();
  await expect(page.getByTestId("project-visibility-card")).toBeVisible();
  await expect(page.getByTestId("project-gallery-card")).toBeHidden();
  await expect(page.getByTestId("project-desktop-cover")).toBeHidden();
  await expect(page.locator('[data-slot="project-edit-header"]')).toBeHidden();
  await expect(page.getByLabel("Type")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const basics = page.getByTestId("project-mobile-basics");
  await expectTarget44(page.getByRole("link", { name: "View on site" }), "app bar eye");
  await expectTarget44(basics.getByRole("button", { name: /Replace/ }), "cover Replace");
  await expectTarget44(basics.getByRole("button", { name: "Remove" }), "cover Remove");
  await basics.getByLabel("Project name", { exact: true }).fill("Skyvoya 2");
  const bar = page.getByTestId("project-mobile-action-bar");
  await expect(bar).toContainText("Unsaved changes · 1 field");
  await expectTarget44(bar.getByRole("button", { name: "Save draft" }), "Save draft");
  await expectTarget44(bar.getByRole("button", { name: "Publish" }), "Publish");
  await expectTarget44(bar.getByRole("button", { name: "Discard" }), "Discard");
  const save = page.waitForRequest((r) => r.url().endsWith(`/api/admin/projects/${ids[1]}/draft`));
  await bar.getByRole("button", { name: "Save draft" }).click();
  expect(((await save).postDataJSON() as { project: { name: string } }).project.name).toBe(
    "Skyvoya 2",
  );
  await expect(page.getByText("Draft saved")).toBeVisible();
  await context.close();
});

test("[PRJ-052] the eye is disabled for a draft; a publish blocked for the cover focuses the cover's Replace", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  await ready(page);
  await expect(page.getByRole("button", { name: "View on site" })).toBeDisabled();
  await expect(page.getByTestId("project-mobile-status")).toContainText("Draft · never published");
  await page.getByTestId("project-mobile-summary").getByLabel("Shown on the card").fill("An app.");
  await page
    .getByTestId("project-mobile-action-bar")
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(page.getByText("Fix 1 field before publishing")).toBeVisible();
  const replace = page
    .getByTestId("project-mobile-basics")
    .getByRole("button", { name: /Replace/ });
  await expect(replace).toHaveAttribute("aria-invalid", "true");
  await expect(replace).toBeFocused();
  await context.close();
});

test("[PRJ-052] the mobile gallery: tapping a photo opens its sheet, tiles are 44px targets, no overflow", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/projects/${ids[1]}`);
  await ready(page);
  const gallery = page.getByTestId("project-mobile-gallery");
  await expect(gallery.getByText(/Gallery\s+·\s+4 \/ 20/)).toBeVisible();
  const tiles = gallery.getByTestId("gallery-item");
  await expect(tiles).toHaveCount(4);
  await expectTarget44(gallery.getByRole("button", { name: "Actions for photo 2" }), "photo 2");
  await expectTarget44(gallery.locator('[data-slot="project-mobile-gallery-add"]'), "Add photos");
  const thumb = tiles.nth(1).locator('[data-slot="gallery-item-thumb"]');
  await thumb.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = (await thumb.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const sheet = page.getByRole("dialog", { name: "Photo 2" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Make cover" }).click();
  await expect(tiles.first()).toHaveAccessibleName("Photo 1 of 4, Screen 2");
  await expect(page.getByTestId("project-mobile-action-bar")).toContainText("Unsaved changes");
  await expectNoHorizontalOverflow(page);
  await context.close();
});

test("[PRJ-085] axe is clean on the mobile list, the open sheet, the delete dialog and the editor (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await axeClean(page, `list ${theme.mode}`);
    await moreOf(page, "Skyvoya").click();
    const sheet = page.getByRole("dialog", { name: "Skyvoya" });
    await expect(sheet).toBeVisible();
    await axeClean(page, `sheet ${theme.mode}`);
    await sheet.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("dialog", { name: "Delete this project?" })).toBeVisible();
    await axeClean(page, `delete dialog ${theme.mode}`);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await context.close();
  // A fresh context: theme cookies set from a deeper path would shadow the list's.
  const editor = await openPage(browser, `/admin/projects/${ids[1]}`);
  for (const theme of themes) {
    await applyTheme(editor.page, theme);
    await ready(editor.page);
    await axeClean(editor.page, `editor ${theme.mode}`);
  }
  await editor.context.close();
});

test("[PRJ-085] mobile controls are named: Reorder <Name> handles, More actions for <Name>, labelled editor fields", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/projects");
  await ready(page);
  for (const name of ["Mobile app (new)", "Skyvoya", "Tripwell", "Canvasly", "Basketly"]) {
    await expect(page.getByRole("button", { name: `Reorder ${name}` })).toBeVisible();
    await expect(moreOf(page, name)).toBeVisible();
  }
  await page.goto(`${prodOrigin}/admin/projects/${ids[1]}`);
  await ready(page);
  const summary = page.getByTestId("project-mobile-summary").getByLabel("Shown on the card");
  await expect(summary).toHaveAccessibleDescription(/Keep it to 2 lines\./);
  await context.close();
});

test("[PRJ-079] the mobile Content row shows the published count and summary and matches Figma 108:4943 (strict Light/Dark, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/content");
  // The rows were written straight to the database: an unchanged reorder revalidates the cached count (as seo.spec).
  const list = (await (await context.request.get(`${prodOrigin}/api/admin/projects`)).json()) as {
    items: { id: string }[];
    orderVersion: number;
  };
  await context.request.put(`${prodOrigin}/api/admin/projects/order`, {
    headers: { origin: prodOrigin },
    data: { ids: list.items.map((i) => i.id), version: list.orderVersion },
  });
  await page.reload();
  const row = page.locator('[data-slot="content-row"]', { hasText: "Projects" });
  await expect(row).toContainText("4 projects · 1 featured");
  await expect(row.locator('[data-slot="content-count"]')).toHaveText("4");
  await expect(row).toHaveAttribute("href", "/admin/projects");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(row, cf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-icon"]'), cf.icon, theme);
    await expectMatchesFigma(row.locator('[data-slot="content-count"]'), cf.count, theme);
  }
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(row, "content-row-projects", {
    // Figma's summary line is the destructive "1 draft needs a cover"; PRJ-079/OD-117 show "N projects · M featured"
    // (muted). The line is masked; the count, label, icon and box are compared.
    maskElements: [row.getByText("4 projects · 1 featured")],
    iconBudget: 44,
  });
  await context.close();
});
