import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  projectEditorFigma as ef,
  projectListFigma as lf,
  projectSaveBarFigma as sf,
} from "../../src/features/projects/components/admin/projects-admin.figma";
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
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import type { RichTextDoc } from "../../src/shared/lib/rich-text/types";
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
const ids: string[] = [];

const DESKTOP = ["desktop-1440", "desktop-1920"];
const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");
const only1920 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1920", "runs on desktop-1920");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

const DAY = 24 * 60 * 60 * 1000;

function key(n: number, suffix: string) {
  return `uploads/2026/e2e00000-0000-4000-8000-${String(n).padStart(12, "0")}${suffix}.webp`;
}

function cover(n: number) {
  return {
    coverKey: key(n, "-w1600"),
    coverVariants: [
      { key: key(n, "-w480"), width: 480, height: 320 },
      { key: key(n, "-w960"), width: 960, height: 640 },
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

const details = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "What I built" }] },
    {
      type: "bulletList",
      content: [
        "Rebuilt flight search, results and seat selection as accessible, reusable components.",
        "Moved the site to Next.js and Tailwind CSS for faster loads on mobile.",
        "Raised user engagement by 25% through UX fixes and lower bounce rates.",
      ].map((text) => ({
        type: "listItem",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      })),
    },
  ],
} as RichTextDoc;

const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] } as RichTextDoc;

type Seed = ProjectSnapshotRow & { status: "published" | "draft"; updatedAt: Date };

/** The five rows of Figma `94:1950`, Skyvoya as drawn in `163:6719`. */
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
    coverPattern: null,
  };
  return [
    {
      ...base,
      ...cover(1),
      slug: "skyvoya",
      name: "Skyvoya",
      role: "Frontend Lead",
      year: 2025,
      liveUrl: "https://skyvoya.app",
      featured: true,
      summary:
        "An accessible, high-performance airline booking website built with Next.js and Tailwind CSS.",
      impact: "+25% user engagement",
      details,
      stack: ["Next.js", "Tailwind CSS", "TypeScript", "Accessibility"],
      gallery: [1, 2, 3, 4, 5, 6, 7].map((n) => photo(n, n <= 4 ? `Screen ${n}` : "")),
      // Close to 2093:16938 (49 / 60; 113 / 160 where Figma shows 116), so the counters keep their drawn widths.
      metaTitle: "Skyvoya — Flight booking case study · Alex Rivera",
      metaDescription:
        "How I rebuilt Skyvoya’s booking flow in Next.js: 32% faster checkout, fewer drop-offs and a reusable fare picker.",
      status: "published",
      updatedAt: new Date(Date.now() - 2 * DAY),
    },
    {
      ...base,
      ...cover(2),
      slug: "tripwell",
      name: "Tripwell",
      role: "Frontend Lead",
      year: 2024,
      liveUrl: "https://tripwell.travel",
      summary: "Trip planning.",
      stack: ["Next.js", "Zustand", "Leaflet"],
      category: "Web apps",
      status: "published",
      updatedAt: new Date(Date.now() - 7 * DAY),
    },
    {
      ...base,
      ...cover(3),
      slug: "canvasly",
      name: "Canvasly",
      role: "Frontend Lead",
      year: 2024,
      liveUrl: "https://canvasly.app",
      summary: "A canvas editor.",
      stack: ["Next.js", "Konva", "Zod"],
      category: "Plugins",
      status: "published",
      updatedAt: new Date(Date.now() - 14 * DAY),
    },
    {
      ...base,
      ...cover(4),
      slug: "basketly",
      name: "Basketly",
      role: "Frontend Lead",
      year: 2023,
      liveUrl: "https://cms.basketly.shop",
      summary: "A shop dashboard.",
      stack: ["Dashboards", "Components", "Charts"],
      category: "Dashboards",
      status: "published",
      updatedAt: new Date(Date.now() - 21 * DAY),
    },
    {
      ...base,
      coverKey: null,
      coverVariants: [],
      slug: "mobile-app-new",
      name: "Mobile app (new)",
      role: "Frontend Lead",
      year: 2026,
      liveUrl: null,
      summary: "",
      stack: [],
      status: "draft",
      updatedAt: new Date(Date.now() - 10_000),
    },
  ];
}

async function setStorage(target: Db, storage: "none" | "configured") {
  await target
    .update(siteSettings)
    .set(
      storage === "configured"
        ? {
            storageAccountId: "e2e-account",
            storageBucket: "e2e-bucket",
            storageAccessKeyId: "e2e-key",
            storagePublicBaseUrl: `${prodOrigin}/e2e-media`,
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

async function resetProjects(
  target: Db,
  options: { storage?: "none" | "configured"; rows?: Seed[] } = {},
) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(projectSlugRedirect);
  await target.delete(project);
  await target.delete(projectOrder);
  ids.length = 0;
  for (const [position, row] of (options.rows ?? figmaProjects()).entries()) {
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
  await setStorage(target, options.storage ?? "configured");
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

async function openPage(
  browser: import("@playwright/test").Browser,
  path: string,
  viewport = { width: 1440, height: 900 },
) {
  const context = await browser.newContext({ viewport });
  await signIn(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (!DESKTOP.includes(testInfo.project.name)) return;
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
    await setStorage(db, "none").catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(!DESKTOP.includes(testInfo.project.name), "runs on the desktop projects");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetProjects(db!);
});

/** After a theme reload: the page (and, on the editor, the lazy rich text editor) has rendered. */
async function ready(page: Page) {
  await expect(page.locator("main h1").filter({ visible: true })).toBeVisible();
  if (/\/admin\/projects\/(?!$)/.test(new URL(page.url()).pathname)) {
    await expect(page.locator('[data-slot="rich-text-document"]')).toBeVisible();
  }
}

/** Hides the sticky topbar and the floating SaveBar before a card's pixel comparison (cards captured while scrolling). */
async function hideOverlays(page: Page) {
  await page.addStyleTag({
    content:
      '[data-testid="project-save-bar"], main ~ *, .sticky.top-0 { visibility: hidden !important; }',
  });
}

/** Card corners (radius 14): Figma clips the Shadow/sm corner rows differently (measured 22 to 27 per corner). */
const CARD_CORNERS = 28;

const listCard = (page: Page) => page.locator('[data-slot="project-table"]');
const rows = (page: Page) => page.locator('[data-slot="project-row"]');
const rowNamed = (page: Page, name: string) => rows(page).filter({ hasText: name });

test("[PRJ-030] the list matches Figma 94:1950 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await expect(rows(page)).toHaveCount(5);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="project-list-header"]'), lf.header, theme);
    await expectMatchesFigma(page.locator('[data-slot="project-list-header"] h1'), lf.title, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="project-list-header"] p'),
      lf.description,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="project-list-actions"]'), lf.actions, theme);
    await expectMatchesFigma(page.locator('[data-slot="project-list-toolbar"]'), lf.toolbar, theme);
    await expectMatchesFigma(page.locator('[data-slot="project-list-tools"]'), lf.tools, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="project-list-tools"] [role="search"]'),
      lf.search,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="project-view-toggle"]'),
      lf.viewToggle,
      theme,
    );
    await expectMatchesFigma(
      page.getByRole("button", { name: "List view" }),
      lf.viewOptionActive,
      theme,
    );
    await expectMatchesFigma(listCard(page), lf.card, theme);
    await expectMatchesFigma(page.locator('[data-slot="project-table-head"]'), lf.head, theme);
    const sky = rowNamed(page, "Skyvoya");
    await expectMatchesFigma(sky, lf.row, theme);
    await expectMatchesFigma(rowNamed(page, "Mobile app (new)"), lf.lastRow, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-row-project"]'), lf.project, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-thumb"]'), lf.thumb, theme);
    await expectMatchesFigma(
      rowNamed(page, "Mobile app (new)").locator('[data-slot="project-thumb"]'),
      lf.emptyThumb,
      theme,
    );
    await expectMatchesFigma(sky.locator('[data-slot="project-row-name"]'), lf.name, theme);
    await expectMatchesFigma(
      sky.locator('[data-slot="project-homepage-badge"]'),
      lf.homeBadge,
      theme,
    );
    await expectMatchesFigma(sky.locator('[data-slot="project-row-host"]'), lf.host, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-row-tags"]'), lf.tags, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-tag"]').first(), lf.tag, theme);
    await expectMatchesFigma(sky.locator('[data-slot="project-row-updated"]'), lf.updated, theme);
    await expectMatchesFigma(
      sky.locator('[data-slot="project-row-actions"]'),
      lf.actionsCell,
      theme,
    );
    await expectMatchesFigma(sky.getByRole("link", { name: "Edit Skyvoya" }), lf.iconButton, theme);
    await expectMatchesFigma(
      sky.getByRole("button", { name: "More actions for Skyvoya" }),
      lf.iconButton,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="project-list-footnote"]'),
      lf.footnote,
      theme,
    );
    await rowNamed(page, "Canvasly").hover();
    await expectMatchesFigma(rowNamed(page, "Canvasly"), lf.hoverRow, theme);
    await page.mouse.move(0, 0);
  }
  await expect(page.locator('[data-slot="project-list-footnote"]')).toHaveText(
    "Showing 5 of 5 · 4 published, 1 draft. Drafts never appear on the site.",
  );
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="project-list-header"]'),
    "projects-list-header",
    { iconBudget: 12 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="project-list-toolbar"]'),
    "projects-list-toolbar",
    // search-01, menu-01 and dashboard-square-01 (the toggle's 16px glyphs sit on Figma's half pixels).
    { iconBudget: 21 },
  );
  // Figma draws Tripwell selected (94:2230).
  await page.getByRole("checkbox", { name: "Select Tripwell" }).click();
  await expectMatchesFigma(rowNamed(page, "Tripwell"), lf.selectedRow, light);
  await page.mouse.move(0, 0);
  await expectScreenshotMatchesFigma(listCard(page), "projects-list-card", {
    // The covers are gradients in Figma and uploads without stored objects here: the four thumbnails are masked
    // (their box and radius are strict above).
    cornerCap: CARD_CORNERS,
    // The "On homepage" badges and the tag cells follow their label widths (Chrome sets Manrope about 1px
    // narrower), so they are masked too; their boxes, padding, radius and colours are strict above.
    maskElements: [0, 1, 2, 3].flatMap((i) => [
      rows(page).nth(i).locator('[data-slot="project-thumb"]'),
      rows(page).nth(i).locator('[data-slot="project-homepage-badge"]'),
      rows(page).nth(i).locator('[data-slot="project-row-tags"]'),
    ]),
    // Fifteen icons: five checkboxes (one tick), four pencils, four more-horizontal, the image tile, the alert and
    // the Continue arrow.
    iconBudget: 23,
  });
  await context.close();
});

test("[PRJ-031] the draft row matches Figma 94:2334: warning line and Continue to the editor", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  const draft = rowNamed(page, "Mobile app (new)");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(draft.locator('[data-slot="project-warning"]'), lf.warning, theme);
    await expectMatchesFigma(
      draft.getByRole("link", { name: "Continue Mobile app (new)" }),
      lf.continue,
      theme,
    );
  }
  await expect(draft).toContainText("Missing cover image and description");
  await draft.getByRole("link", { name: "Continue Mobile app (new)" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/projects/${ids[4]}$`));
  await context.close();
});

test("[PRJ-032] the row menu has the 116:5653 look (strict; undrawn for projects, OD-143)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await page.getByRole("button", { name: "More actions for Skyvoya" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expectMatchesFigma(menu, lf.menu, theme);
    await page.keyboard.press("Escape");
  }
  await context.close();
});

test("[PRJ-033] the bulk bar matches Figma 94:2160 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  const bar = page.getByRole("region", { name: "Bulk actions" });
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await page.getByRole("checkbox", { name: "Select Tripwell" }).click();
    await expect(bar).toContainText("1 project selected");
    await expectMatchesFigma(bar, lf.bulk, theme);
    await expectMatchesFigma(bar.locator("p"), lf.bulkCount, theme);
    await expectMatchesFigma(bar.getByRole("button", { name: "Publish" }), lf.bulkAction, theme);
    await expectMatchesFigma(bar.getByRole("button", { name: "Delete" }), lf.bulkDelete, theme);
    await expectMatchesFigma(
      bar.getByRole("button", { name: "Clear selection" }),
      lf.bulkClear,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await page.getByRole("checkbox", { name: "Select Tripwell" }).click();
  await page.mouse.move(0, 0);
  await expectScreenshotMatchesFigma(bar, "projects-bulk-bar", {
    // Four 16px icons (checkmark-circle-02, note-edit, delete-02, cancel-01): measured 110 (8 + 4 x 26 = 112);
    // the three action glyphs sit on Figma's half pixels after the 30px buttons.
    iconBudget: 26,
  });
  await context.close();
});

test("[PRJ-033] bulk publish with one failing draft: one toast with the counts, the failed row stays selected", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const rowsWithReady = figmaProjects();
  rowsWithReady.push({
    ...rowsWithReady[4]!,
    ...cover(9),
    slug: "ready-draft",
    name: "Ready draft",
    summary: "Ready to go.",
  });
  await resetProjects(db!, { rows: rowsWithReady });
  const { context, page } = await openPage(browser, "/admin/projects?tab=drafts");
  await expect(rows(page)).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Select all projects" }).click();
  const bar = page.getByRole("region", { name: "Bulk actions" });
  await expect(bar).toContainText("2 projects selected");
  await bar.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("1 published · 1 needs fixes")).toBeVisible();
  // The published row left the Drafts tab; the failing draft stays and stays selected.
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: "Select Mobile app (new)" })).toBeChecked();
  await expect(bar).toContainText("1 project selected");
  const api = await page.request.get(`${prodOrigin}/api/projects`);
  expect(JSON.stringify(await api.json())).toContain("Ready draft");
  await context.close();
});

test("[PRJ-034] reorder mode: keyboard moves with aria-disabled at the ends, saved across a reload", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  await page.getByRole("button", { name: "Reorder" }).click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("checkbox", { name: /^Select/ })).toHaveCount(0);
  await expectMatchesFigma(page.getByRole("button", { name: "Reorder Skyvoya" }), lf.handle, light);
  await expectMatchesFigma(rowNamed(page, "Skyvoya"), lf.row, light);
  const up = page.getByRole("button", { name: "Move Skyvoya up" });
  await expect(up).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "Move Mobile app (new) down" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  // Keyboard: the handle picks up, ↓ moves, Space drops.
  const handle = page.getByRole("button", { name: "Reorder Skyvoya" });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Skyvoya, position 2 of 5")).toBeAttached();
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/projects/order") && r.status() === 200,
  );
  await page.keyboard.press("Space");
  await saved;
  // The move buttons: Enter on Move down at the end stays put and keeps focus.
  const last = page.getByRole("button", { name: "Move Mobile app (new) down" });
  await last.focus();
  await page.keyboard.press("Enter");
  await expect(last).toBeFocused();
  await page.reload();
  await expect(rows(page).nth(0)).toContainText("Tripwell");
  await expect(rows(page).nth(1)).toContainText("Skyvoya");
  // Reorder is off with a tab or search.
  await page.goto(`${prodOrigin}/admin/projects?q=sky`);
  await expect(page.getByRole("button", { name: "Reorder" })).toBeDisabled();
  await context.close();
});

test("[PRJ-035] grid view renders the rows as cards in the 109:5128 look (strict; undrawn, OD-143)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects?view=grid");
  const cards = page.locator('[data-slot="project-card"]');
  await expect(cards).toHaveCount(5);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(cards.first(), lf.gridCard, theme);
    await expectMatchesFigma(
      cards.first().locator('[data-slot="project-thumb"]'),
      lf.gridThumb,
      theme,
    );
  }
  // Three columns.
  const boxes = await Promise.all([0, 1, 2, 3].map((i) => cards.nth(i).boundingBox()));
  expect(boxes[0]!.y).toBe(boxes[2]!.y);
  expect(boxes[3]!.y).toBeGreaterThan(boxes[0]!.y);
  await context.close();
});

test("[PRJ-036] the first run matches Figma 101:4484 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetProjects(db!, { rows: [] });
  const { context, page } = await openPage(browser, "/admin/projects");
  const empty = page.locator(
    // The desktop layout (the mobile list below lg renders the same empty state, hidden here).
    '[data-slot="project-list-page"] [data-slot="project-first-run"] [data-slot="empty-state"]',
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(empty, lf.firstRun, theme);
    await expectMatchesFigma(empty.locator('[data-slot="empty-state-icon"]'), lf.emptyIcon, theme);
    await expectMatchesFigma(
      empty.locator('[data-slot="empty-state-title"]'),
      lf.emptyTitle,
      theme,
    );
    await expectMatchesFigma(
      empty.locator('[data-slot="empty-state-description"]'),
      lf.emptyDescription,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(empty).toContainText("No projects yet");
  await expectScreenshotMatchesFigma(empty, "projects-first-run", {
    // The 24px code-folder and the 16px plus-sign.
    iconBudget: 16,
  });
  await context.close();
});

test("[PRJ-036] the first run is axe clean in Light and Dark: the empty state is not inside the table", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetProjects(db!, { rows: [] });
  const { context, page } = await openPage(browser, "/admin/projects");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expect(
      page.locator('[data-slot="project-list-page"] [data-slot="project-first-run"]'),
    ).toBeVisible();
    // The table holds its head only; the first-run state follows it inside the card (aria-required-children).
    await expect(
      page.getByRole("table", { name: "Projects" }).locator('[data-slot="project-first-run"]'),
    ).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${theme.mode}`).toEqual([]);
  }
  await context.close();
});

test("[PRJ-037] the edit header matches Figma 163:6724 (strict, visual)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const header = page.locator('[data-slot="project-edit-header"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(header, ef.headerGroup, theme);
    await expectMatchesFigma(
      header.getByRole("link", { name: "All projects" }),
      ef.backLink,
      theme,
    );
    await expectMatchesFigma(header.locator("h1"), ef.pageTitle, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(header.locator("h1")).toHaveText("Skyvoya");
  await expect(header).toContainText("Live on the site · last published 2 days ago");
  await expectScreenshotMatchesFigma(header, "projects-edit-header", { iconBudget: 12 });
  await context.close();
});

async function editorCard(page: Page, testId: string) {
  const card = page.getByTestId(testId);
  await card.scrollIntoViewIfNeeded();
  return card;
}

test("[PRJ-038] the Basics card matches Figma 163:6739 (strict, visual)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const card = await editorCard(page, "project-basics-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.basics }, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-card-header"]'), ef.header, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-card-body"]'), ef.body, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-row"]').first(), ef.fieldRow, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-row"]').nth(2),
      ef.fieldRowHelper,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="project-toggle"]'), ef.toggle, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-cover-row"]'), ef.coverRow, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-cover-thumb"]'),
      ef.coverThumb,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "projects-basics", {
    maskOutside: card.locator('[data-slot="project-card-body"]'),
    extraBudget: 8,
    // Masked: the dashed cover row (a sample screenshot in Figma, Chrome's dash pattern; strict above), the switch
    // (its own baseline) and the field glyphs: calendar-03 and github are two-tone in Figma, and Figma's globe-02
    // instance differs from the Hugeicons glyph in most of its 16px box (measured 91 with it compared).
    maskElements: [
      card.locator('[data-slot="project-cover-row"]'),
      card.locator('[data-slot="switch"]').first(),
      card.getByLabel("Live site").locator("xpath=preceding-sibling::span"),
      card.getByLabel("Year").locator("xpath=preceding-sibling::span"),
      card.getByLabel("Source code").locator("xpath=preceding-sibling::span"),
    ],
    cornerCap: CARD_CORNERS,
    // The select chevron.
    iconBudget: 22,
  });
  await context.close();
});

test("[PRJ-039] the Content card matches Figma 163:6766 (strict, visual)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const card = await editorCard(page, "project-content-card");
  await expect(card.locator('[data-slot="rich-text-document"]')).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.content }, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-stack-box"]'), ef.chipBox, theme);
    await expectMatchesFigma(card.locator('[data-slot="project-slug-box"]'), ef.slugBox, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-slug-box"] > span'),
      ef.slugPrefix,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "projects-content", {
    maskOutside: card.locator('[data-slot="project-card-body"]'),
    extraBudget: 8,
    // Masked, each strict above or covered by its own baseline: the rich text field (RTE specs), the stack chip
    // input (drawn focused with "Zus" typed) and the slug box (its prefix is the site host).
    maskElements: [
      card.locator('[data-slot="rich-text-field"], [data-slot="rich-text-loading"]').first(),
      card.locator('[data-slot="project-stack"]'),
      card.locator('[data-slot="project-slug"]'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 8,
  });
  await context.close();
});

test("[PRJ-040] the Gallery card matches Figma 163:6841 (strict, visual outside the photo grid)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const card = await editorCard(page, "project-gallery-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.gallery }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-card-body"]'),
      ef.galleryBody,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="project-dropzone"]'), ef.dropzone, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-gallery-label"]'),
      ef.galleryLabel,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(card.locator('[data-slot="gallery-item"]')).toHaveCount(7);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "projects-gallery", {
    maskOutside: card.locator('[data-slot="project-card-body"]'),
    extraBudget: 8,
    // As EXP-037: the grid shows Figma's mixed tile states (each compared in experience-gallery-item.spec) and the
    // dropzone is strict above.
    maskElements: [
      card.locator('[data-slot="project-gallery-grid"]'),
      card.locator('[data-slot="project-dropzone"]'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 8,
  });
  await context.close();
});

test("[PRJ-041] the Search & sharing card matches Figma 2093:16938 (strict, visual)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const card = await editorCard(page, "project-sharing-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.sharing }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-card-header"]'),
      ef.headerTitleOnly,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="project-share"]'), ef.shareCard, theme);
    await expectMatchesFigma(card.getByTestId("project-og-card"), ef.ogCard, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(card.getByLabel("Meta title")).toHaveAttribute(
    "placeholder",
    /^Skyvoya — An accessible · /,
  );
  await expect(card).toContainText("49 / 60");
  await expect(card).toContainText("113 / 160");
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "projects-sharing", {
    maskOutside: card.locator('[data-slot="project-card-body"]'),
    extraBudget: 8,
    // The generated OG image draws the Marketing pattern (vector art); its text is strict above.
    maskElements: [card.locator('[data-slot="project-og-image"]')],
    cornerCap: CARD_CORNERS,
    iconBudget: 20,
  });
  await context.close();
});

test("[PRJ-042] the Visibility and Danger zone cards match Figma 163:6868 / 163:6882 (strict, visual)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const card = await editorCard(page, "project-visibility-card");
  const danger = page.getByTestId("project-danger-zone");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.visibility }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="project-card-header"]'),
      ef.headerTitleOnly,
      theme,
    );
    await expectMatchesFigma(danger, ef.danger, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "projects-visibility", {
    maskOutside: card.locator('[data-slot="project-card-body"]'),
    extraBudget: 8,
    maskElements: [
      card.locator('[data-slot="switch"]').first(),
      card.locator('[data-slot="switch"]').nth(1),
    ],
    cornerCap: CARD_CORNERS,
  });
  await expectScreenshotMatchesFigma(danger, "projects-danger", {
    maskOutside: danger.getByRole("button", { name: "Delete" }),
    maskElements: [danger.getByRole("button", { name: "Delete" }).locator("svg")],
  });
  await danger.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toContainText("Delete this project?");
  await context.close();
});

test("[PRJ-043] the preview column matches Figma 163:6888 / 163:6918 and updates without requests", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const preview = page.getByTestId("project-live-preview");
  const readyCard = page.getByTestId("project-ready");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(preview, ef.preview, theme);
    await expectMatchesFigma(preview.locator(":scope > div").first(), ef.previewHeader, theme);
    await expectMatchesFigma(preview.locator(":scope > div").nth(1), ef.stage, theme);
    await expectMatchesFigma(page.getByTestId("project-preview-card"), ef.previewCard, theme);
    await expectMatchesFigma(
      preview.locator('[data-slot="project-preview-cover"]'),
      ef.previewCover,
      theme,
    );
    await expectMatchesFigma(preview.locator(":scope > div").nth(2), ef.previewFooter, theme);
    await expectMatchesFigma(readyCard, ef.ready, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(preview, "projects-live-preview", {
    // The cover is a sample screenshot in Figma; the chip widths follow their labels (chip box strict above).
    maskElements: [
      preview.locator('[data-slot="project-preview-cover"]'),
      preview.locator('[data-slot="preview-chips"]'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 31,
  });
  await expectScreenshotMatchesFigma(readyCard, "projects-ready", {
    cornerCap: CARD_CORNERS,
    iconBudget: 16,
  });
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.getByLabel("Project name").filter({ visible: true }).fill("Skyvoya Next");
  await expect(page.getByTestId("project-preview-card")).toContainText("Skyvoya Next");
  expect(requests.filter((u) => u.includes("/api/"))).toEqual([]);
  await context.close();
});

test("[PRJ-044] the Save Bar matches Figma 163:6938 (strict, visual) and leaving asks Leave without saving?", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="admin-save-bar"]'), sf.bar, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await page.getByLabel("Project name").filter({ visible: true }).fill("Skyvoya 2");
  await page.getByLabel("Impact").filter({ visible: true }).fill("+30% engagement");
  await page.getByLabel("Your role").filter({ visible: true }).fill("Lead");
  const bar = page.locator('[data-slot="admin-save-bar"]');
  await expect(bar).toContainText("3 fields edited");
  await expectScreenshotMatchesFigma(bar, "projects-save-bar", {
    // The shared AdminSaveBar (its own baselines in e2e/design-system/admin-save-bar.spec.ts). Measured 44 outside
    // the bar corners: the rounded corners of Save draft and Publish (radius 8) are anti-aliased differently.
    cornerCap: CARD_CORNERS,
    extraBudget: 40,
  });
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Overview" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Leave without saving?");
  await expect(dialog).toContainText(
    "You changed 3 fields on this project. If you leave now, those changes are lost.",
  );
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Project name").filter({ visible: true })).toHaveValue("Skyvoya 2");
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Overview" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await context.close();
});

test("[PRJ-044] create, save a draft, publish, and read the project from the public API", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  test.setTimeout(120_000);
  const { context, page } = await openPage(browser, "/admin/projects");
  await page.getByRole("link", { name: "Add project" }).click();
  await expect(page).toHaveURL(/\/admin\/projects\/new$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New project");
  await page.getByLabel("Project name").filter({ visible: true }).fill("E2E Northwind");
  await page.getByLabel("Your role").filter({ visible: true }).fill("Platform Engineer");
  await page.getByLabel("Year").filter({ visible: true }).fill("2025");
  await page.getByLabel("Summary").filter({ visible: true }).fill("Runs the platform.");
  const bar = page.getByTestId("project-save-bar");
  await bar.getByRole("button", { name: "Save draft" }).click();
  // The toast sits above the SaveBar, so Publish stays clickable at once.
  const savedToast = page.getByText("Draft saved");
  await expect(savedToast).toBeVisible();
  const toastBox = (await savedToast.boundingBox())!;
  const publish = bar.getByRole("button", { name: "Publish" });
  const publishBox = (await publish.boundingBox())!;
  expect(toastBox.y + toastBox.height).toBeLessThan(publishBox.y);
  await publish.click({ trial: true, timeout: 2_000 });
  await expect(page).toHaveURL(/\/admin\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Draft · never published").filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel("Detail page URL").filter({ visible: true })).toHaveValue(
    "e2e-northwind",
  );
  expect((await page.request.get(`${prodOrigin}/api/projects/e2e-northwind`)).status()).toBe(404);
  // Without a cover the publish is blocked with the failing check.
  await publish.click();
  await expect(page.getByText("Fix 1 field before publishing")).toBeVisible();
  // A cover from the database stands in for an upload (storage here is fictional); the editor reloads it.
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const [row] = await db!.select().from(project).where(eq(project.id, id));
  // A first save keeps a new project's values in its columns (no draft yet); a later save writes the draft.
  await db!
    .update(project)
    .set(
      row!.draft
        ? { draft: { ...row!.draft, ...cover(20) }, version: row!.version + 1 }
        : { ...cover(20), version: row!.version + 1 },
    )
    .where(eq(project.id, id));
  await page.reload();
  await ready(page);
  await bar.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText(/Live on the site · last published/)).toBeVisible();
  const pub = await page.request.get(`${prodOrigin}/api/projects/e2e-northwind`);
  expect(pub.status()).toBe(200);
  expect((await pub.json()).name).toBe("E2E Northwind");
  const listed = await page.request.get(`${prodOrigin}/api/projects`);
  expect(JSON.stringify(await listed.json())).toContain("E2E Northwind");
  // The list shows it as published, and Add project opens an empty editor again.
  await page.getByRole("link", { name: "All projects" }).click();
  await expect(rowNamed(page, "E2E Northwind")).toContainText("Published");
  await page.getByRole("link", { name: "Add project" }).click();
  // Next keeps the visited editor mounted but hidden (Activity): the visible one is a fresh, empty form.
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(
    "New project",
  );
  await expect(page.getByLabel("Project name").filter({ visible: true })).toHaveValue("");
  await context.close();
});

test("[PRJ-044] a save from a second tab answers 409 and keeps the edits", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  const second = await context.newPage();
  await second.goto(`${prodOrigin}/admin/projects/${ids[0]}`);
  await second.getByLabel("Impact").fill("+40% engagement");
  await second.getByTestId("project-save-bar").getByRole("button", { name: "Save draft" }).click();
  await expect(second.getByText("Draft saved")).toBeVisible();
  await page.getByLabel("Project name").filter({ visible: true }).fill("Skyvoya Two");
  await page.getByTestId("project-save-bar").getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText(/This project changed in another tab/)).toBeVisible();
  await expect(page.getByLabel("Project name").filter({ visible: true })).toHaveValue(
    "Skyvoya Two",
  );
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.getByLabel("Impact").filter({ visible: true })).toHaveValue("+40% engagement");
  await expect(page.getByLabel("Project name").filter({ visible: true })).toHaveValue(
    "Skyvoya Two",
  );
  await page.getByTestId("project-save-bar").getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();
  await context.close();
});

test("[PRJ-010] the editor shows the process route's refusal of a narrow cover (route mocked; the 1600 px check is project-routes.db.test)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetProjects(db!, {
    rows: figmaProjects().map((p, i) =>
      i === 0 ? { ...p, coverKey: null, coverVariants: [] } : p,
    ),
  });
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  // Storage is fictional here (no R2): presign and PUT are answered by the test; the process route answers as the
  // server does for a narrow cover (its pixel check is covered by project-routes.db.test.ts).
  const processBodies: unknown[] = [];
  await page.route("**/api/admin/storage/presign", (route) =>
    route.fulfill({
      json: {
        key: "uploads/2026/e2e00000-0000-4000-8000-0000000000cc.png",
        url: `${prodOrigin}/e2e-put/cover`,
        headers: { "content-type": "image/png" },
      },
    }),
  );
  await page.route("**/e2e-put/**", (route) => route.fulfill({ status: 200, body: "" }));
  await page.route("**/api/admin/projects/media/process", async (route) => {
    processBodies.push(route.request().postDataJSON());
    await route.fulfill({
      status: 400,
      json: { error: { code: "invalid_media", message: "Use an image at least 1600 px wide" } },
    });
  });
  await ready(page);
  await page
    .getByLabel("Upload cover image")
    .filter({ visible: true })
    .setInputFiles({
      name: "narrow.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
  const row = page.getByTestId("project-cover-row").filter({ visible: true });
  await expect(row.getByRole("alert")).toHaveText("Use an image at least 1600 px wide");
  expect(processBodies).toEqual([
    { key: "uploads/2026/e2e00000-0000-4000-8000-0000000000cc.png", kind: "cover" },
  ]);
  await expect(page.getByTestId("project-save-bar")).not.toContainText("Unsaved changes");
  await context.close();
});

test("[PRJ-012] without storage the uploads are off with the Settings alert, and presign answers 409", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetProjects(db!, { storage: "none" });
  const { context, page } = await openPage(browser, `/admin/projects/${ids[0]}`);
  await expect(page.getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
    "href",
    "/admin/settings#storage",
  );
  await expect(page.getByRole("button", { name: "Upload photos" })).toBeDisabled();
  await expect(
    page
      .getByTestId("project-cover-row")
      .filter({ visible: true })
      .getByRole("button", { name: "Replace" }),
  ).toBeDisabled();
  const presign = await context.request.post(`${prodOrigin}/api/admin/storage/presign`, {
    headers: { origin: prodOrigin },
    data: { contentType: "image/png", size: 1000 },
  });
  expect(presign.status()).toBe(409);
  expect((await presign.json()).error.code).toBe("storage_not_configured");
  const process = await context.request.post(`${prodOrigin}/api/admin/projects/media/process`, {
    headers: { origin: prodOrigin },
    data: { kind: "cover", key: "uploads/2026/e2e00000-0000-4000-8000-0000000000dd.png" },
  });
  expect(process.status()).toBe(409);
  await context.close();
});

test("[PRJ-085] the list, grid, bulk bar, editor, row menu and dialogs have no axe violations (Light, Dark)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/projects");
  for (const theme of themes.slice(0, 2)) {
    await page.goto(`${prodOrigin}/admin/projects`);
    await applyTheme(page, theme);
    await ready(page);
    await page.getByRole("checkbox", { name: "Select Tripwell" }).click();
    await expect(page.getByRole("region", { name: "Bulk actions" })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "More actions for Skyvoya" }).click();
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
    await page
      .getByRole("region", { name: "Bulk actions" })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(page.getByRole("dialog")).toContainText("Delete this project?");
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations,
    ).toEqual([]);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await page.goto(`${prodOrigin}/admin/projects?view=grid`);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.goto(`${prodOrigin}/admin/projects/${ids[0]}`);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await context.close();
});

test("[PRJ-030] at 1920 the list and the editor keep their drawn widths without horizontal overflow", async ({
  browser,
}, testInfo) => {
  only1920(testInfo);
  const viewport = { width: 1920, height: 1080 };
  const { context, page } = await openPage(browser, "/admin/projects", viewport);
  await ready(page);
  await expect(rows(page)).toHaveCount(5);
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
  expect(await overflow()).toBe(false);
  const head = await page.locator('[data-slot="project-table-head"]').boundingBox();
  const row = await rowNamed(page, "Skyvoya").boundingBox();
  expect(head!.width).toBe(row!.width);
  await page.goto(`${prodOrigin}/admin/projects/${ids[0]}`);
  await ready(page);
  expect(await overflow()).toBe(false);
  const form = await page.getByTestId("project-basics-card").boundingBox();
  const preview = await page.getByTestId("project-live-preview").boundingBox();
  // Two columns: the 720 form and the 360 preview side by side.
  expect(form!.width).toBe(720);
  expect(preview!.width).toBe(360);
  expect(preview!.x).toBeGreaterThan(form!.x + form!.width);
  await context.close();
});
