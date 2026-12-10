import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { sectionsFigma } from "../../src/features/sections/components/sections.figma";
import {
  techStackAdminFigma as af,
  techStackDialogFigma as df,
  techStackSheetFigma as sf,
} from "../../src/features/tech-stack/components/admin/tech-stack-admin.figma";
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
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";
import { dropdownMenuFigma } from "../../src/shared/ui/dropdown-menu/dropdown-menu.figma";
import { menuItemFigma } from "../../src/shared/ui/menu-item/menu-item.figma";
import {
  ADMIN_DISPLAY,
  ADMIN_STACK,
  logoKey,
  logoOfKey,
  logoWebp,
  type FixtureGroup,
} from "../fixtures/tech-stack/admin";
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

/** The fictional storage's public base (as `E2E_MEDIA_BASE` of the public specs), answered by `serveLogos`. */
const MEDIA_BASE = "https://e2e-media.example.test";

const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

/** Group and technology ids by name, filled by `resetStack`. */
const groupIds = new Map<string, string>();
const techIds = new Map<string, string>();

async function setStorage(target: Db, storage: "none" | "configured") {
  await target
    .update(siteSettings)
    .set(
      storage === "configured"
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

async function resetStack(
  target: Db,
  options: { storage?: "none" | "configured"; groups?: FixtureGroup[] } = {},
) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(techStackGroups);
  await target.delete(techStackSettings);
  groupIds.clear();
  techIds.clear();
  const groups = options.groups ?? ADMIN_STACK;
  for (const [gi, group] of groups.entries()) {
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
          monogram: tech.monogram ?? "",
          logoKey: key,
          logoVariants: technologyLogoVariants(key),
          visible: tech.visible ?? true,
          position: ti,
        })
        .returning({ id: technologies.id });
      techIds.set(tech.name, t!.id);
    }
  }
  await target
    .insert(techStackSettings)
    .values({ id: 1, ...ADMIN_DISPLAY, groupsVersion: 1, version: 1 });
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

/** Serves the fixture logos for the fictional storage (public media URLs must be https). */
async function serveLogos(page: Page) {
  await page.route(`${MEDIA_BASE}/**`, async (route) => {
    const logo = logoOfKey(new URL(route.request().url()).pathname);
    if (!logo) return route.fulfill({ status: 404, body: "" });
    await route.fulfill({ body: await logoWebp(logo), contentType: "image/webp" });
  });
}

async function openPage(browser: Browser, path: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signIn(context);
  const page = await context.newPage();
  await serveLogos(page);
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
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
    await db.delete(techStackGroups).catch(() => {});
    await db.delete(techStackSettings).catch(() => {});
    await setStorage(db, "none").catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  only1440(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetStack(db!);
});

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Tech stack", level: 1 })).toBeVisible();
}

/**
 * Differing pixels allowed beyond the icon and corner budgets (measured 2026-12-07, budget in brackets): a missing
 * tile, its dashed `destructive-border` (Figma and Chrome lay the dashes out differently) and the 18px upload-04
 * about 57 to 113 each (110); the dashed Add tile about 5 (10); the GitHub glyph, rasterised from its SVG and shown
 * at 28px against Figma's vector, about 105 (110). Cards: Frontend 113 (120), Backend & data 195 (230), Tools 110
 * (120), AI 5 (10).
 */
const VISUAL_EXTRA = { missingTile: 110, addTile: 10, githubGlyph: 110 } as const;

/** Card corners (radius 14): Figma clips the Shadow/sm corner rows differently (as Education and Projects). */
const CARD_CORNERS = 28;

const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const card = (page: Page, name: string) =>
  page.locator('[data-slot="tech-group-card"]').filter({
    has: page.locator('[data-slot="tech-group-name"]', { hasText: exactly(name) }),
  });
const tileNames = (page: Page, group: string) =>
  card(page, group).locator('[data-slot="tech-tile-label"]').allTextContents();
const groupNames = (page: Page) => page.locator('[data-slot="tech-group-name"]').allTextContents();
const tile = (page: Page, name: string) =>
  page.locator('[data-slot="tech-tile"]').filter({
    has: page.locator('[data-slot="tech-tile-label"]', { hasText: exactly(name) }),
  });
const sheet = (page: Page) => page.locator('[data-slot="tech-sheet"]');
const banner = (page: Page) => page.locator('[data-slot="tech-missing-banner"]');
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
const groupLive = (page: Page) => page.locator('[data-slot="tech-stack-live-region"]');
const tileLive = (page: Page, group: string) =>
  card(page, group).locator('[data-slot="tech-group-live-region"]');
const display = (page: Page) => page.locator('[data-slot="tech-display-card"]');

async function groupVersion(name: string) {
  const [row] = await db!
    .select({ version: techStackGroups.version })
    .from(techStackGroups)
    .where(eq(techStackGroups.id, groupIds.get(name)!));
  return row!.version;
}

async function techVersion(name: string) {
  const [row] = await db!
    .select({ version: technologies.version })
    .from(technologies)
    .where(eq(technologies.id, techIds.get(name)!));
  return row!.version;
}

/** A write from a "second tab" (the admin API), so the open page holds a stale version. */
async function fromSecondTab(
  context: BrowserContext,
  method: "put" | "delete",
  path: string,
  data: unknown,
) {
  const res = await context.request[method](`${prodOrigin}/api/admin/tech-stack${path}`, {
    headers: { origin: prodOrigin },
    data,
  });
  expect(res.status(), await res.text()).toBe(200);
}

async function dragTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

const centre = async (locator: import("@playwright/test").Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** A delete confirm on the shared Dialog `87:873` (the drawn box, header, icon, title and Cancel; the text widths
 * and the confirm label follow the copy). */
async function expectDeleteConfirm(confirm: import("@playwright/test").Locator, theme: E2eTheme) {
  // Radix focuses Cancel on open; its ring is not part of the drawn box: focus the dialog itself first.
  await confirm.focus();
  const { width, padding, gap, radius, border, background, shadow } = dialogFigma.content;
  await expectMatchesFigma(
    confirm,
    { width, padding, gap, radius, border, background, shadow },
    theme,
  );
  await expectMatchesFigma(confirm.locator('[data-slot="dialog-icon"]'), dialogFigma.icon, theme);
  const { font, lineHeight, color } = dialogFigma.title;
  await expectMatchesFigma(
    confirm.locator('[data-slot="dialog-title"]'),
    { height: 24, font, lineHeight, color, radius: 0 },
    theme,
  );
  await expectMatchesFigma(
    confirm.getByRole("button", { name: "Cancel" }),
    dialogFigma.cancel,
    theme,
  );
  const confirmButton = dialogFigma.confirm;
  await expectMatchesFigma(
    confirm.getByRole("button", { name: "Delete", exact: true }),
    {
      height: confirmButton.height,
      padding: confirmButton.padding,
      radius: confirmButton.radius,
      background: confirmButton.background,
      color: confirmButton.color,
      font: confirmButton.font,
    },
    theme,
  );
}

// ----- Figma -----

test("[TEC-030] the header and the Missing logos banner match Figma 97:2780 / 97:2785 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const header = page.locator('[data-slot="tech-stack-header"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="tech-stack-page"]'), af.content, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-stack-columns"]'), af.columns, theme);
    await expectMatchesFigma(header, af.header, theme);
    await expectMatchesFigma(header.locator("h1"), af.title, theme);
    await expectMatchesFigma(header.locator("p"), af.description, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-stack-actions"]'), af.actions, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-add-group"]'), af.addGroup, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="tech-add-technology"]'),
      af.addTechnology,
      theme,
    );
    await expectMatchesFigma(banner(page), af.banner, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="tech-missing-banner-title"]'),
      af.bannerTitle,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="tech-missing-banner-description"]'),
      af.bannerDescription,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="tech-missing-banner-upload"]'),
      af.bannerUpload,
      theme,
    );
  }
  await expect(page.locator('[data-slot="admin-topbar"]')).toContainText("Content");
  await expect(page.locator('[data-slot="admin-topbar"]')).toContainText("Tech stack");
  await expect(header.locator("p")).toHaveText(
    "Logos shown in the auto-scrolling Tech Stack strip. Group them so the order makes sense.",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "3 technologies are missing a logo",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-description"]')).toHaveText(
    "Next.js, Node.js and PostgreSQL show initials on the site until you upload an SVG.",
  );
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(header, "tech-stack-header", { iconBudget: 16 });
  await expectScreenshotMatchesFigma(banner(page), "tech-stack-banner", { iconBudget: 24 });
  await context.close();
});

test("[TEC-031] the four group cards match Figma 97:2805 / 97:2850 / 97:2886 / 97:2922 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(page.locator('[data-slot="tech-stack-groups"]'), af.groups, theme);
    for (const [name, height] of [
      ["Frontend", 221],
      ["Backend & data", 221],
      ["Tools", 195],
      ["AI", 195],
    ] as const) {
      const c = card(page, name);
      await expectMatchesFigma(c, { ...af.card, height }, theme);
      await expectMatchesFigma(c.locator('[data-slot="tech-group-header"]'), af.cardHeader, theme);
      await expectMatchesFigma(c.locator('[data-slot="tech-group-handle"]'), af.handle, theme);
      await expectMatchesFigma(c.locator('[data-slot="tech-group-name"]'), af.groupName, theme);
      await expectMatchesFigma(c.locator('[data-slot="tech-group-count"]'), af.groupCount, theme);
      await expectMatchesFigma(c.locator('[data-slot="tech-group-more"]'), af.more, theme);
      await expectMatchesFigma(
        c.locator('[data-slot="tech-group-grid"]'),
        { ...af.grid, height: height - 67 },
        theme,
      );
    }
    const github = tile(page, "GitHub");
    await expectMatchesFigma(github, af.tile, theme);
    await expectMatchesFigma(github.locator('[data-slot="tech-tile-logo"]'), af.logoFrame, theme);
    await expectMatchesFigma(github.locator("img"), af.logoImage, theme);
    await expectMatchesFigma(github.locator('[data-slot="tech-tile-name"]'), af.tileName, theme);
    const next = tile(page, "Next.js");
    await expectMatchesFigma(next, af.missingTile, theme);
    await expect(next).toHaveCSS("border-top-style", "dashed");
    await expectMatchesFigma(next.locator('[data-slot="tech-tile-logo"]'), af.missingFrame, theme);
    await expectMatchesFigma(next.locator('[data-slot="tech-tile-hint"]'), af.tileHint, theme);
    const addTools = card(page, "Tools").locator('[data-slot="tech-add-tile"]');
    await expectMatchesFigma(addTools, af.addTile, theme);
    await expect(addTools).toHaveCSS("border-top-style", "dashed");
    // In a row with a hint every tile and the Add tile take its 122 height (`97:2830`, `97:2846`).
    await expectMatchesFigma(tile(page, "React"), { ...af.tile, height: 122 }, theme);
    await expectMatchesFigma(
      card(page, "Frontend").locator('[data-slot="tech-add-tile"]'),
      { ...af.addTile, height: 122 },
      theme,
    );
  }
  await expect(card(page, "Frontend").locator('[data-slot="tech-group-count"]')).toHaveText(
    "5 items",
  );
  expect(await tileNames(page, "Frontend")).toEqual([
    "Next.js",
    "React",
    "TypeScript",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  await expect(tile(page, "Next.js")).toHaveAccessibleName("Edit Next.js, no logo");
  await expect(tile(page, "GitHub")).toHaveAccessibleName("Edit GitHub");
  await expect(page.getByRole("button", { name: "Frontend actions" })).toBeVisible();
  await applyTheme(page, light);
  await ready(page);
  for (const [name, baseline] of [
    ["Frontend", "tech-stack-group-frontend"],
    ["Backend & data", "tech-stack-group-backend"],
    ["Tools", "tech-stack-group-tools"],
    ["AI", "tech-stack-group-ai"],
  ] as const) {
    const c = card(page, name);
    // Centred in the viewport: a card scrolled only "into view" sits on a fractional bottom edge and loses a row.
    await c.evaluate((el) => el.scrollIntoView({ block: "center" }));
    // Figma draws the logos of these technologies as 40px `muted` initials tiles (OD-177: the admin shows the logo
    // in a plain frame), so their logo frames are masked; GitHub, drawn as its logo, is compared.
    const masked = await c
      .locator('[data-slot="tech-tile"]:not([data-missing])')
      .filter({ hasNot: page.getByText("GitHub", { exact: true }) })
      .locator('[data-slot="tech-tile-logo"]')
      .all();
    const missingTiles = await c.locator('[data-slot="tech-tile"][data-missing]').count();
    const github = await c.getByText("GitHub", { exact: true }).count();
    await expectScreenshotMatchesFigma(c, baseline, {
      cornerCap: CARD_CORNERS,
      iconBudget: 24,
      extraBudget:
        VISUAL_EXTRA.missingTile * missingTiles +
        VISUAL_EXTRA.addTile +
        VISUAL_EXTRA.githubGlyph * github,
      maskElements: masked,
    });
  }
  await context.close();
});

test("[TEC-033] the Display card matches Figma 97:2961 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(display(page), af.display, theme);
    await expectMatchesFigma(display(page).locator("h2"), af.displayTitle, theme);
    const toggles = display(page).locator('[data-slot="tech-display-toggle"]');
    await expectMatchesFigma(toggles.nth(0), af.toggleAutoScroll, theme);
    await expectMatchesFigma(toggles.nth(1), af.toggle, theme);
    await expectMatchesFigma(toggles.nth(2), af.toggle, theme);
    await expectMatchesFigma(
      display(page).locator('[data-slot="tech-display-speed"] [data-slot="input-field"]'),
      af.speedField,
      theme,
    );
    await expectMatchesFigma(display(page).locator("select"), af.speedBox, theme);
  }
  await expect(display(page).getByRole("switch", { name: "Auto-scroll" })).toBeChecked();
  await expect(display(page).getByRole("switch", { name: "Show names" })).toBeChecked();
  await expect(
    display(page).getByRole("switch", { name: "Grayscale until hover" }),
  ).not.toBeChecked();
  await expect(display(page).getByLabel("Scroll speed")).toHaveValue("slow");
  await expect(display(page).locator("select option:checked")).toHaveText("Slow (40s per loop)");
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(display(page), "tech-stack-display-card", {
    cornerCap: CARD_CORNERS,
    iconBudget: 16,
  });
  await context.close();
});

test("[TEC-032] a hidden tile dims its content with the 'Hidden' caption (strict, OD-179) and is not counted in the banner", async ({
  browser,
}) => {
  await resetStack(db!, {
    groups: ADMIN_STACK.map((g) => ({
      ...g,
      technologies: g.technologies.map((t) =>
        t.name === "Next.js" || t.name === "Figma" ? { ...t, visible: false } : t,
      ),
    })),
  });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    const figma = tile(page, "Figma");
    await expectMatchesFigma(figma, { ...af.tile, height: 122 }, theme);
    await expectMatchesFigma(
      figma.locator('[data-slot="tech-tile-content"]'),
      af.hiddenContent,
      theme,
    );
    await expectMatchesFigma(
      figma.locator('[data-slot="tech-tile-hidden"]'),
      af.hiddenCaption,
      theme,
    );
  }
  await expect(tile(page, "Figma")).toContainText("Hidden");
  await expect(tile(page, "Next.js")).toContainText("Upload logo");
  await expect(tile(page, "Next.js")).toContainText("Hidden");
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "2 technologies are missing a logo",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-description"]')).toHaveText(
    "Node.js and PostgreSQL show initials on the site until you upload an SVG.",
  );
  await context.close();
});

test("[TEC-076] the Sections row reads '14 tools · 3 missing logos' and the sidebar counts 14 (Figma 91:1469, 89:971)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/sections");
  const row = page
    .locator('[data-slot="section-row"][data-section="stack"]')
    .filter({ visible: true });
  await expect(row).toContainText("14 tools · 3 missing logos");
  const nav = page
    .locator('[data-slot="admin-nav-item"]')
    .filter({ hasText: "Tech stack", visible: true });
  await expect(nav.locator('[data-slot="nav-count"]').last()).toHaveText(/^,?\s*14$/);
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    await expectMatchesFigma(
      row.locator('[data-slot="section-row-body"]'),
      { ...sectionsFigma.row, border: undefined, height: 62 },
      theme,
    );
    await expectMatchesFigma(
      row,
      { width: 718, height: 63, radius: 0, border: sectionsFigma.row.border },
      theme,
    );
    await expectMatchesFigma(nav, { ...adminNavItemFigma.default, width: 231 }, theme);
  }
  await applyTheme(page, light);
  await expect(row).toBeVisible();
  await expectScreenshotMatchesFigma(row, "sections-row-tech-stack", { iconBudget: 24 });
  await expectScreenshotMatchesFigma(nav, "sidebar-nav-tech-stack", { iconBudget: 16 });
  await context.close();
});

test("[TEC-039] the sheet (edit and new) in the 97:3186 frame (strict Light/Dark/violet, OD-179)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    // The first field takes focus on open; its ring is not part of the drawn box.
    await sheet(page).getByLabel("Name").blur();
    await expectMatchesFigma(sheet(page), sf.sheet, theme);
    expect((await sheet(page).boundingBox())!.x).toBe(1440 - 480);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-header"]'), sf.header, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-title"]'), sf.title, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="tech-sheet-description"]'),
      sf.description,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-close"]'), sf.close, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-body"]'), sf.body, theme);
    for (const slot of ["name", "group"]) {
      const field = sheet(page).locator(
        `[data-slot="tech-field-${slot}"] [data-slot="input-field"]`,
      );
      await expectMatchesFigma(field, sf.field, theme);
      await expectMatchesFigma(field.locator("label").first(), sf.fieldLabel, theme);
      await expectMatchesFigma(field.locator("input, select"), sf.box, theme);
    }
    await expectMatchesFigma(
      sheet(page).locator('[data-slot="tech-field-initials"] [data-slot="input-field"]'),
      sf.fieldWithHelper,
      theme,
    );
    await expectMatchesFigma(page.getByTestId("tech-logo-row"), sf.logoRow, theme);
    await expectMatchesFigma(sheet(page).locator('[data-slot="tech-field-show"]'), sf.show, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-footer"]'), sf.footer, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-delete"]'), sf.delete, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-save"]'), sf.save, theme);
  }
  await expect(page.getByRole("dialog", { name: "Edit technology" })).toHaveAccessibleDescription(
    "Changes publish when you click Save.",
  );
  await expect(sheet(page).getByLabel("Name")).toHaveValue("GitHub");
  await expect(sheet(page).getByLabel("Group")).toHaveValue(groupIds.get("Tools")!);
  await expect(sheet(page).getByLabel("Initials")).toHaveAttribute("placeholder", "G");
  await expect(sheet(page)).toContainText(
    "Shown on the site when there is no logo. Up to 3 characters.",
  );
  await expect(sheet(page)).toContainText("Hidden technologies stay here.");
  await expect(page.getByTestId("tech-logo-row")).toContainText(
    "SVG, PNG, JPEG or WebP. Square works best; SVG is converted to PNG.",
  );
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await page.getByRole("button", { name: "Add technology", exact: true }).click();
  // The theme switch reloads the page: wait until the sheet's URL state is written first.
  await expect(page).toHaveURL(/\?edit=new$/);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("dialog", { name: "Add technology" })).toBeVisible();
    await expectMatchesFigma(sheet(page), sf.sheet, theme);
    await expectMatchesFigma(page.locator('[data-slot="tech-sheet-footer"]'), sf.footer, theme);
    await expectMatchesFigma(page.getByTestId("tech-logo-row"), sf.logoRow, theme);
  }
  await expect(page.locator('[data-slot="tech-sheet-delete"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="tech-sheet-save"]')).toHaveText("Add technology");
  await expect(page.getByTestId("tech-logo-row")).toContainText("No logo yet");
  await context.close();
});

test("[TEC-036] the group dialog and ⋯ menu on the shared Dialog and DropdownMenu (strict Light/Dark/violet, OD-180)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await page.getByRole("button", { name: "Add group" }).click();
    const dialog = page.getByRole("dialog", { name: "Add group" });
    await expect(dialog).toBeVisible();
    await expectMatchesFigma(dialog, df.dialog, theme);
    await expectMatchesFigma(dialog.locator('[data-slot="dialog-title"]'), df.title, theme);
    await expect(dialog.getByLabel("Group name")).toHaveAccessibleDescription(
      "Shown above its logos on the site.",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Tools actions" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Rename",
      "Add technology",
      "Move up",
      "Move down",
      "Delete group",
    ]);
    // The shared Dropdown Menu `116:762`: 5 items and the separator before the destructive one, as drawn.
    await expectMatchesFigma(menu, dropdownMenuFigma.content, theme);
    await expectMatchesFigma(
      menu.locator('[data-slot="dropdown-menu-separator"]'),
      dropdownMenuFigma.separator,
      theme,
    );
    // Items at rest (opened by pointer, nothing highlighted): Move up as a default item, Delete group destructive.
    await expectMatchesFigma(
      menu.getByRole("menuitem", { name: "Move up" }),
      menuItemFigma.default,
      theme,
    );
    await expectMatchesFigma(
      menu.getByRole("menuitem", { name: "Delete group" }),
      menuItemFigma.destructive,
      theme,
    );
    await menu.getByRole("menuitem", { name: "Delete group" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete Tools?" });
    await expect(confirm).toBeVisible();
    await expectDeleteConfirm(confirm, theme);
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
  }
  await page.getByRole("button", { name: "Frontend actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Move up" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "AI actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Move down" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.keyboard.press("Escape");
  await context.close();
});

test("[TEC-037] with no group: the empty state, the Display card, Add technology disabled with 'Add a group first' (strict, OD-182)", async ({
  browser,
}) => {
  await resetStack(db!, { groups: [] });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const empty = page.locator('[data-slot="tech-stack-empty"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(empty.locator('[data-slot="empty-state"]'), af.emptyState, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="tech-add-technology"]'),
      af.addTechnologyDisabled,
      theme,
    );
  }
  await expect(empty).toContainText("No technologies yet");
  await expect(empty).toContainText(
    "Add a group such as Frontend, then add the tools you use. They appear in the Tech Stack section of your homepage.",
  );
  await expect(display(page)).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  const addTech = page.locator('[data-slot="tech-add-technology"]');
  await expect(addTech).toHaveAttribute("aria-disabled", "true");
  await expect(addTech).toHaveAccessibleDescription(/Add a group first/);
  await addTech.focus();
  await expect(page.getByRole("tooltip")).toHaveText("Add a group first");
  // Playwright treats aria-disabled as disabled for clicks: the key press does what a click would.
  await addTech.press("Enter");
  await expect(sheet(page)).toHaveCount(0);
  // ?edit=new without a group does not open the sheet.
  await page.goto(`${prodOrigin}/admin/stack?edit=new`);
  await ready(page);
  await expect(sheet(page)).toHaveCount(0);
  // A group with no technology shows only its Add tile.
  await empty.getByRole("button", { name: "Add group" }).click();
  await page.getByRole("dialog", { name: "Add group" }).getByLabel("Group name").fill("Frontend");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Group added")).toBeVisible();
  await expect(card(page, "Frontend").locator('[data-slot="tech-tile"]')).toHaveCount(0);
  await expect(card(page, "Frontend").locator('[data-slot="tech-add-tile"]')).toBeVisible();
  await expect(card(page, "Frontend").locator('[data-slot="tech-group-count"]')).toHaveText(
    "0 items",
  );
  await expect(addTech).not.toHaveAttribute("aria-disabled", "true");
  await context.close();
});

test("[TEC-037] a failed read shows the admin error boundary (with Retry) inside the shell; the page loads again once the read works", async ({
  browser,
}) => {
  // The settings table is renamed on the test branch for this test only, so the uncached admin read throws (it has
  // no missing-table fallback, unlike the public read). Risk: while it is renamed, a background regeneration of `/`
  // would cache the public read's missing-table fallback (no stack). `e2eDbLock` keeps other specs off the branch,
  // and `restore` (also run by `finally` when an assertion fails) renames it back and saves the group order through
  // the API, which revalidates `tech-stack`.
  await db!.execute(sql`alter table tech_stack_settings rename to tech_stack_settings_e2e_off`);
  let restored = false;
  const restore = async () => {
    if (restored) return;
    restored = true;
    await db!.execute(sql`alter table tech_stack_settings_e2e_off rename to tech_stack_settings`);
    const api = await browser.newContext();
    try {
      await signIn(api);
      const state = await (await api.request.get(`${prodOrigin}/api/admin/tech-stack`)).json();
      const saved = await api.request.put(`${prodOrigin}/api/admin/tech-stack/groups/order`, {
        headers: { origin: prodOrigin },
        data: {
          ids: (state.groups as { id: string }[]).map((g) => g.id),
          version: state.groupsVersion,
        },
      });
      expect(saved.ok(), `revalidate tech-stack: ${saved.status()}`).toBe(true);
    } finally {
      await api.close();
    }
  };
  try {
    const { context, page } = await openPage(browser, "/admin/stack");
    const boundary = page.getByText("Couldn't load this page");
    await expect(boundary).toBeVisible();
    await expect(
      page.getByText("Something went wrong while reading the latest data. Try again in a moment."),
    ).toBeVisible();
    // Inside the shell: the sidebar is still there, the page content is not.
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page.locator('[data-slot="tech-group-card"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await restore();
    await page.getByRole("button", { name: "Retry" }).click();
    // reset() re-renders the segment; a refresh makes the server read again.
    await expect(async () => {
      if (await boundary.isVisible()) {
        await page.reload();
      }
      await expect(page.locator('[data-slot="tech-group-card"]').first()).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 20_000 });
    await context.close();
  } finally {
    await restore();
  }
});

// ----- Groups -----

test("[TEC-036] add a group, rename it, and a taken name is refused inline", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const addGroup = page.getByRole("button", { name: "Add group" });
  await addGroup.click();
  const dialog = page.getByRole("dialog", { name: "Add group" });
  await expect(dialog.getByLabel("Group name")).toBeFocused();
  await dialog.getByRole("button", { name: "Add group" }).click();
  await expect(dialog.getByLabel("Group name")).toHaveAttribute("aria-invalid", "true");
  await dialog.getByLabel("Group name").fill("  tools ");
  await dialog.getByRole("button", { name: "Add group" }).click();
  await expect(dialog).toContainText("A group with this name already exists.");
  await expect(dialog.getByLabel("Group name")).toBeFocused();
  await dialog.getByLabel("Group name").fill("Design");
  await dialog.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByText("Group added")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(addGroup).toBeFocused();
  expect(await groupNames(page)).toEqual(["Frontend", "Backend & data", "Tools", "AI", "Design"]);
  // Rename from ⋯; focus returns to ⋯.
  const more = page.getByRole("button", { name: "Design actions" });
  await more.click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const rename = page.getByRole("dialog", { name: "Rename group" });
  await expect(rename.getByLabel("Group name")).toHaveValue("Design");
  await rename.getByLabel("Group name").fill("AI");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(rename).toContainText("A group with this name already exists.");
  await rename.getByLabel("Group name").fill("Design tools");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Group renamed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Design tools actions" })).toBeFocused();
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual([
    "Frontend",
    "Backend & data",
    "Tools",
    "AI",
    "Design tools",
  ]);
  await context.close();
});

test("[TEC-036] delete an empty group and a group with technologies: the confirm copy, the tiles gone, the toast", async ({
  browser,
}) => {
  await resetStack(db!, { groups: [...ADMIN_STACK, { name: "Spare", technologies: [] }] });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.getByRole("button", { name: "Spare actions" }).click();
  await page.getByRole("menuitem", { name: "Delete group" }).click();
  const confirmEmpty = page.getByRole("dialog", { name: "Delete Spare?" });
  await expect(confirmEmpty).toContainText("This group is empty.");
  await confirmEmpty.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Group deleted")).toBeVisible();
  await expect(card(page, "Spare")).toHaveCount(0);
  await page.getByRole("button", { name: "Tools actions" }).click();
  await page.getByRole("menuitem", { name: "Delete group" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete Tools?" });
  await expect(confirm).toContainText(
    "Its 3 technologies are removed from the site and the admin. This can't be undone.",
  );
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(confirm).toBeHidden();
  await expect(card(page, "Tools")).toHaveCount(0);
  await expect(tile(page, "GitHub")).toHaveCount(0);
  // Focus goes to the next group's handle.
  await expect(page.getByRole("button", { name: "Reorder AI" })).toBeFocused();
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual(["Frontend", "Backend & data", "AI"]);
  // The delete answered the new group order version: the next group reorder saves.
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await page.getByRole("button", { name: "Reorder AI" }).focus();
  for (const key of ["Space", "ArrowUp", "Space"]) await page.keyboard.press(key);
  expect((await saved).status()).toBe(200);
  await context.close();
});

test("[TEC-034] group reorder by keyboard: refused ends, the live region, saved", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const first = page.getByRole("button", { name: "Reorder Frontend" });
  await expect(first).toHaveAccessibleDescription("Can move down only");
  await expect(page.getByRole("button", { name: "Reorder AI" })).toHaveAccessibleDescription(
    "Can move up only",
  );
  await first.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(groupLive(page)).toHaveText("Frontend is already first, position 1 of 4.");
  await page.keyboard.press("ArrowDown");
  await expect(groupLive(page)).toHaveText("Frontend, position 2 of 4");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await page.keyboard.press("Space");
  expect((await saved).status()).toBe(200);
  expect(await groupNames(page)).toEqual(["Backend & data", "Frontend", "Tools", "AI"]);
  // Escape cancels a pick-up.
  await page.getByRole("button", { name: "Reorder AI" }).focus();
  for (const key of ["Space", "ArrowUp"]) await page.keyboard.press(key);
  await page.keyboard.press("Escape");
  await expect(groupLive(page)).toHaveText("Reordering AI cancelled.");
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual(["Backend & data", "Frontend", "Tools", "AI"]);
  await context.close();
});

test("[TEC-034] group reorder by pointer on the handle and by the ⋯ Move up, saved", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const dropped = page.waitForResponse((r) =>
    r.url().endsWith("/api/admin/tech-stack/groups/order"),
  );
  // Backend & data's handle is inside the 900px viewport (the lower cards are below it).
  await dragTo(
    page,
    await centre(page.getByRole("button", { name: "Reorder Backend & data" })),
    await centre(card(page, "Frontend").locator('[data-slot="tech-group-header"]')),
  );
  expect((await dropped).status()).toBe(200);
  expect(await groupNames(page)).toEqual(["Backend & data", "Frontend", "Tools", "AI"]);
  const moved = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await page.getByRole("button", { name: "Tools actions" }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  expect((await moved).status()).toBe(200);
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual(["Backend & data", "Tools", "Frontend", "AI"]);
  await context.close();
});

test("[TEC-034] with one group the handle is aria-disabled", async ({ browser }) => {
  await resetStack(db!, { groups: [ADMIN_STACK[0]!] });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await expect(page.getByRole("button", { name: "Reorder Frontend" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await context.close();
});

test("[TEC-034] a failed group order save reverts and drops the queued save", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const calls: string[] = [];
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/admin/tech-stack/groups/order", async (route) => {
    calls.push(route.request().postData() ?? "");
    if (calls.length === 1) {
      await held;
      await route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Reorder AI" }).focus();
  for (const key of ["Space", "ArrowUp", "Space", "Space", "ArrowUp", "Space"])
    await page.keyboard.press(key);
  expect(await groupNames(page)).toEqual(["Frontend", "AI", "Backend & data", "Tools"]);
  release();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect.poll(() => groupNames(page)).toEqual(["Frontend", "Backend & data", "Tools", "AI"]);
  await page.waitForTimeout(500);
  expect(calls).toHaveLength(1);
  await page.unroute("**/api/admin/tech-stack/groups/order");
  await page.reload();
  await ready(page);
  expect(await groupNames(page)).toEqual(["Frontend", "Backend & data", "Tools", "AI"]);
  await context.close();
});

// ----- Tiles -----

test("[TEC-035] tile reorder by Alt+arrows: the focus stays on the moved tile, refused ends quoted, saved", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const react = tile(page, "React");
  await react.focus();
  const saved = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`),
  );
  await page.keyboard.press("Alt+ArrowRight");
  expect((await saved).status()).toBe(200);
  await expect(tileLive(page, "Frontend")).toHaveText("React, position 3 of 5 in Frontend");
  await expect(react).toBeFocused();
  expect(await tileNames(page, "Frontend")).toEqual([
    "Next.js",
    "TypeScript",
    "React",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  const again = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`),
  );
  await page.keyboard.press("Alt+ArrowUp");
  expect((await again).status()).toBe(200);
  await expect(react).toBeFocused();
  // Plain arrows and Enter keep their button meaning: Enter opens the sheet, no move.
  await page.keyboard.press("ArrowRight");
  expect(await tileNames(page, "Frontend")).toEqual([
    "Next.js",
    "React",
    "TypeScript",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  // The ends are refused and said (again on a repeated press).
  // A refused press is a no-op, so it is pressed again until the live region says so (a late answer of the moves
  // above can still overwrite the region once). The saves above must be settled first, and the press only goes out
  // while the end tile holds the focus, so a late focus restore can never move another tile.
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await tile(page, "Next.js").focus();
    await expect(tile(page, "Next.js")).toBeFocused({ timeout: 1_000 });
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(tileLive(page, "Frontend")).toHaveText(
      "Next.js is already first, position 1 of 5 in Frontend.",
      { timeout: 1_000 },
    );
  }).toPass({ timeout: 15_000 });
  await expect(async () => {
    await tile(page, "shadcn/ui").focus();
    await expect(tile(page, "shadcn/ui")).toBeFocused({ timeout: 1_000 });
    await page.keyboard.press("Alt+ArrowRight");
    await expect(tileLive(page, "Frontend")).toHaveText(
      /^shadcn\/ui is already last, position 5 of 5 in Frontend\.​?$/,
      { timeout: 1_000 },
    );
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press("Alt+ArrowDown");
  await expect(tileLive(page, "Frontend")).toHaveText(
    /^shadcn\/ui is already last, position 5 of 5 in Frontend\.​?$/,
  );
  await page.reload();
  await ready(page);
  expect(await tileNames(page, "Frontend")).toEqual([
    "Next.js",
    "React",
    "TypeScript",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  await context.close();
});

test("[TEC-035] tile reorder by pointer drops on the nearest tile and does not open the sheet", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const saved = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`),
  );
  await dragTo(page, await centre(tile(page, "shadcn/ui")), await centre(tile(page, "React")));
  expect((await saved).status()).toBe(200);
  const moved = ["Next.js", "shadcn/ui", "React", "TypeScript", "Tailwind CSS"];
  expect(await tileNames(page, "Frontend")).toEqual(moved);
  await expect(sheet(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  expect(await tileNames(page, "Frontend")).toEqual(moved);
  await context.close();
});

test("[TEC-035] a failed tile order save reverts the group", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.route("**/api/admin/tech-stack/groups/*/order", (route) =>
    route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } }),
  );
  await tile(page, "Claude").focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect.poll(() => tileNames(page, "AI")).toEqual(["Claude", "OpenAI", "Gemini", "MCP"]);
  await context.close();
});

// ----- The sheet -----

test("[TEC-041] add a technology from Add technology: the first group preselected, saved at the end", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const add = page.getByRole("button", { name: "Add technology", exact: true });
  await add.click();
  await expect(page).toHaveURL(/\?edit=new$/);
  const dialog = page.getByRole("dialog", { name: "Add technology" });
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await expect(dialog.getByLabel("Group")).toHaveValue(groupIds.get("Frontend")!);
  // An empty name is refused in the browser, focus on the field.
  await dialog.getByRole("button", { name: "Add technology" }).click();
  await expect(dialog.getByLabel("Name")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await dialog.getByLabel("Name").fill("Redux");
  await expect(dialog.getByLabel("Initials")).toHaveAttribute("placeholder", "R");
  await dialog.getByLabel("Initials").fill("Rx");
  await dialog.getByRole("button", { name: "Add technology" }).click();
  await expect(page.getByText("Technology saved")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  expect((await tileNames(page, "Frontend")).at(-1)).toBe("Redux");
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "4 technologies are missing a logo",
  );
  await page.reload();
  await ready(page);
  expect((await tileNames(page, "Frontend")).at(-1)).toBe("Redux");
  await context.close();
});

test("[TEC-038] an Add tile opens ?edit=new&group=<id> with its group preselected", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.getByRole("button", { name: "Add technology to AI" }).click();
  await expect(page).toHaveURL(new RegExp(`\\?edit=new&group=${groupIds.get("AI")}$`));
  const dialog = page.getByRole("dialog", { name: "Add technology" });
  await expect(dialog.getByLabel("Group")).toHaveValue(groupIds.get("AI")!);
  await dialog.getByLabel("Name").fill("Cursor");
  await dialog.getByRole("button", { name: "Add technology" }).click();
  await expect(page.getByText("Technology saved")).toBeVisible();
  expect(await tileNames(page, "AI")).toEqual(["Claude", "OpenAI", "Gemini", "MCP", "Cursor"]);
  await expect(page.getByRole("button", { name: "Add technology to AI" })).toBeFocused();
  // An unknown group falls back to the first group.
  await page.goto(`${prodOrigin}/admin/stack?edit=new&group=00000000-0000-4000-8000-00000000ffff`);
  await expect(
    page.getByRole("dialog", { name: "Add technology" }).getByLabel("Group"),
  ).toHaveValue(groupIds.get("Frontend")!);
  await context.close();
});

test("[TEC-036] ⋯ Add technology opens the sheet with that group preselected", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.getByRole("button", { name: "Tools actions" }).click();
  await page.getByRole("menuitem", { name: "Add technology" }).click();
  const dialog = page.getByRole("dialog", { name: "Add technology" });
  await expect(dialog.getByLabel("Group")).toHaveValue(groupIds.get("Tools")!);
  await dialog.getByLabel("Name").fill("Linear");
  await dialog.getByRole("button", { name: "Add technology" }).click();
  await expect(page.getByText("Technology saved")).toBeVisible();
  expect((await tileNames(page, "Tools")).at(-1)).toBe("Linear");
  await context.close();
});

test("[TEC-041] edit and move to another group: the tile is updated and lands at the end of the new group", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "React").click();
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await expect(page).toHaveURL(new RegExp(`\\?edit=${techIds.get("React")}$`));
  await dialog.getByLabel("Name").fill("React 19");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Technology saved")).toBeVisible();
  await expect(dialog).toBeHidden();
  // The close has reached the URL before the reopen below.
  await expect(page).toHaveURL(`${prodOrigin}/admin/stack`);
  expect(await tileNames(page, "Frontend")).toEqual([
    "Next.js",
    "React 19",
    "TypeScript",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  await expect(tile(page, "React 19")).toBeFocused();
  await tile(page, "React 19").click();
  await dialog.getByLabel("Group").selectOption({ label: "Tools" });
  const moved = page.waitForResponse(
    (r) =>
      r.url().endsWith(`/api/admin/tech-stack/technologies/${techIds.get("React")}`) &&
      r.request().method() === "PUT",
  );
  await dialog.getByRole("button", { name: "Save changes" }).click();
  const response = await moved;
  expect(response.status()).toBe(200);
  expect(((await response.json()) as { technology: { groupId: string } }).technology.groupId).toBe(
    groupIds.get("Tools"),
  );
  await expect(dialog).toBeHidden();
  expect(await tileNames(page, "Tools")).toEqual(["Figma", "GitHub", "VS Code", "React 19"]);
  expect(await tileNames(page, "Frontend")).not.toContain("React 19");
  await expect(card(page, "Frontend").locator('[data-slot="tech-group-count"]')).toHaveText(
    "4 items",
  );
  // Both groups took their new versions: a tile reorder in each saves.
  for (const [group, name] of [
    ["Tools", "Figma"],
    ["Frontend", "Next.js"],
  ] as const) {
    const saved = page.waitForResponse((r) =>
      r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get(group)}/order`),
    );
    await tile(page, name).focus();
    await page.keyboard.press("Alt+ArrowRight");
    expect((await saved).status()).toBe(200);
  }
  await page.reload();
  await ready(page);
  expect(await tileNames(page, "Tools")).toEqual(["GitHub", "Figma", "VS Code", "React 19"]);
  await context.close();
});

test("[TEC-030] the banner count and names follow a hide", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "Node.js").click();
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByRole("switch", { name: "Show on site" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "2 technologies are missing a logo",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-description"]')).toHaveText(
    "Next.js and PostgreSQL show initials on the site until you upload an SVG.",
  );
  await expect(tile(page, "Node.js")).toContainText("Hidden");
  await context.close();
});

/** Answers the browser's storage traffic for one logo upload (no R2 here; the routes' tests cover the server). */
async function fakeUpload(page: Page, n: string) {
  const base = `uploads/2026/e2e7ec00-0000-4000-8000-${n.padStart(12, "0")}`;
  const seen = { presign: [] as unknown[], put: [] as Buffer[], process: [] as unknown[] };
  await page.route("**/api/admin/storage/presign", async (route) => {
    seen.presign.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        key: `${base}.png`,
        url: `${prodOrigin}/e2e-put/logo`,
        headers: { "content-type": "image/png" },
      },
    });
  });
  await page.route("**/e2e-put/**", async (route) => {
    seen.put.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    await route.fulfill({ status: 200, body: "" });
  });
  await page.route("**/api/admin/tech-stack/media/process", async (route) => {
    seen.process.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        kind: "logo",
        key: `${base}-w256.webp`,
        variants: [
          { key: `${base}-w128.webp`, width: 128, height: 128 },
          { key: `${base}-w256.webp`, width: 256, height: 256 },
        ],
        width: 256,
        height: 256,
      },
    });
  });
  return seen;
}

test("[TEC-044] Upload logos opens the first missing technology with focus on Upload; a saved logo updates the banner", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.getByRole("button", { name: "Upload logos" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await expect(dialog.getByLabel("Name")).toHaveValue("Next.js");
  await expect(page.getByTestId("tech-logo-row-pick")).toBeFocused();
  await expect(page.getByTestId("tech-logo-row-pick")).toHaveText("Upload");
  // The svg of a drawn logo (GitHub's glyph stands in for Next.js here).
  await fakeUpload(page, "6");
  await page.getByLabel("Upload logo").setInputFiles("e2e/fixtures/tech-stack/logos/github.svg");
  await expect(page.getByTestId("tech-logo-row")).toContainText("github.svg");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "2 technologies are missing a logo",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-description"]')).toHaveText(
    "Node.js and PostgreSQL show initials on the site until you upload an SVG.",
  );
  await expect(tile(page, "Next.js")).toHaveAccessibleName("Edit Next.js");
  await context.close();
});

test("[TEC-012] an SVG logo is rasterised in the browser and only a PNG is uploaded", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("Node.js")}`);
  await expect(sheet(page)).toBeVisible();
  const seen = await fakeUpload(page, "99");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect width="200" height="100" fill="#1d4ed8"/><script>window.__svgRan = true</script></svg>`;
  await page.getByLabel("Upload logo").setInputFiles({
    name: "node-logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(svg),
  });
  await expect(page.getByTestId("tech-logo-row")).toContainText("node-logo.svg");
  expect(seen.presign).toHaveLength(1);
  expect((seen.presign[0] as { contentType: string }).contentType).toBe("image/png");
  expect(seen.put).toHaveLength(1);
  expect([...seen.put[0]!.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(seen.put[0]!.toString("utf8")).not.toContain("<svg");
  expect((await sharp(seen.put[0]!).metadata()).format).toBe("png");
  expect(seen.process).toEqual([
    { key: "uploads/2026/e2e7ec00-0000-4000-8000-000000000099.png", kind: "logo" },
  ]);
  expect(await page.evaluate(() => (window as { __svgRan?: boolean }).__svgRan)).toBeUndefined();
  await context.close();
});

test("[TEC-014] storage not configured disables the logo row and links the storage settings; Upload logos stays enabled", async ({
  browser,
}) => {
  await resetStack(db!, { storage: "none" });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const upload = page.getByRole("button", { name: "Upload logos" });
  await expect(upload).toBeEnabled();
  await upload.click();
  await expect(page.getByTestId("tech-logo-row-pick")).toBeDisabled();
  const link = sheet(page).getByRole("link", { name: "Configure Storage" });
  await expect(link).toHaveAttribute("href", "/admin/settings#storage");
  await expect(sheet(page).locator('[data-slot="tech-storage-alert"]')).toContainText(
    "Storage isn't configured yet.",
  );
  await context.close();
});

test("[TEC-038] ?edit=<id> reopens the sheet after a reload, Back closes it, an unknown id toasts and closes", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await expect(page).toHaveURL(new RegExp(`\\?edit=${techIds.get("GitHub")}$`));
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Edit technology" })).toBeVisible();
  await expect(sheet(page).getByLabel("Name")).toHaveValue("GitHub");
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/stack$/);
  await page.goto(`${prodOrigin}/admin/stack?edit=00000000-0000-4000-8000-00000000ffff`);
  await expect(page.getByText("This technology no longer exists")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/stack$/);
  await context.close();
});

test("[TEC-043] closing a dirty sheet by ×, Esc, the scrim or Back asks the leave dialog", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await sheet(page).getByLabel("Name").fill("GitHub Actions");
  await sheet(page).getByLabel("Initials").fill("GA");
  const closers: (() => Promise<unknown>)[] = [
    () => sheet(page).getByRole("button", { name: "Close" }).click(),
    () => page.keyboard.press("Escape"),
    () => page.mouse.click(200, 450),
    () => page.goBack(),
  ];
  for (const close of closers) {
    await close();
    await expect(leaveDialog(page)).toBeVisible();
    await expect(leaveDialog(page)).toContainText(
      "You changed 2 fields on this technology. If you leave now, those changes are lost.",
    );
    await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByLabel("Name")).toHaveValue("GitHub Actions");
    await expect(page).toHaveURL(new RegExp(`\\?edit=${techIds.get("GitHub")}$`));
  }
  await page.goBack();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/stack$/);
  // A clean sheet closes at once.
  await tile(page, "GitHub").click();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(leaveDialog(page)).toHaveCount(0);
  await context.close();
});

test("[TEC-042] Delete asks 'Delete <Name>?'; Cancel refocuses the clicked Delete; Delete removes the tile", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "VS Code").click();
  const del = sheet(page).getByRole("button", { name: "Delete" });
  await del.click();
  const confirm = page.getByRole("dialog", { name: "Delete VS Code?" });
  await expect(confirm).toContainText(
    "It is removed from the site and the admin. This can't be undone.",
  );
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(del).toBeFocused();
  await del.click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Technology deleted")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(tile(page, "VS Code")).toHaveCount(0);
  // The closing sheet's ?edit= of the deleted id is not taken for an unknown link.
  await expect(page.getByText("This technology no longer exists")).toHaveCount(0);
  // The delete answered the group's new version: the next tile reorder saves.
  const saved = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Tools")}/order`),
  );
  await tile(page, "Figma").focus();
  await page.keyboard.press("Alt+ArrowRight");
  expect((await saved).status()).toBe(200);
  await context.close();
});

test("[TEC-030] the banner shows while one visible technology lacks a logo ('shows', singular) and disappears once none does", async ({
  browser,
}) => {
  await resetStack(db!, {
    groups: ADMIN_STACK.map((g) => ({
      ...g,
      technologies: g.technologies.map((t) =>
        t.name === "Node.js" || t.name === "PostgreSQL" ? { ...t, logo: "mcp" } : t,
      ),
    })),
  });
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "1 technology is missing a logo",
  );
  await expect(page.locator('[data-slot="tech-missing-banner-description"]')).toHaveText(
    "Next.js shows initials on the site until you upload an SVG.",
  );
  await tile(page, "Next.js").click();
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByRole("switch", { name: "Show on site" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(banner(page)).toHaveCount(0);
  await context.close();
});

test("[TEC-040] the logo row: a wrong file type errors inline, a dropped file uploads, Remove clears the logo", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  const row = page.getByTestId("tech-logo-row");
  await expect(row.getByRole("button", { name: "Replace" })).toBeEnabled();
  await page.getByLabel("Upload logo").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  await expect(row.getByRole("alert")).toHaveText("Use an SVG, PNG, JPG or WebP logo");
  const seen = await fakeUpload(page, "8");
  // Drop a file on the row (OD-94).
  const png = await sharp({
    create: { width: 64, height: 64, channels: 4, background: "#111111" },
  })
    .png()
    .toBuffer();
  await row.evaluate(
    (el, bytes) => {
      const file = new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" });
      const data = new DataTransfer();
      data.items.add(file);
      el.dispatchEvent(
        new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data }),
      );
      el.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }),
      );
    },
    [...png],
  );
  await expect(row).toContainText("dropped.png");
  expect(seen.process).toHaveLength(1);
  // Remove clears the logo: the tile becomes the missing state after Save, and the banner counts it.
  await row.getByRole("button", { name: "Remove" }).click();
  await expect(row).toContainText("No logo yet");
  await expect(row.getByTestId("tech-logo-row-pick")).toHaveText("Upload");
  await sheet(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(tile(page, "GitHub")).toHaveAccessibleName("Edit GitHub, no logo");
  await expect(page.locator('[data-slot="tech-missing-banner-title"]')).toHaveText(
    "4 technologies are missing a logo",
  );
  await context.close();
});

test("[TEC-041] a failed save is an inline alert with Retry (no toast under the sheet); Retry saves", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  let failures = 1;
  await page.route(`**/api/admin/tech-stack/technologies/${techIds.get("GitHub")}`, (route) => {
    if (route.request().method() === "PUT" && failures-- > 0)
      return route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } });
    return route.continue();
  });
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByLabel("Initials").fill("GH");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("Couldn't save changes. Check your connection and try again.");
  await expect(alert.getByRole("button", { name: "Retry" })).toBeFocused();
  await expect(page.getByText("Couldn't save changes", { exact: true })).toHaveCount(0);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Technology saved")).toBeVisible();
  await context.close();
});

test("[TEC-042] the technology Delete confirm on the shared Dialog (strict Light/Dark/violet)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await sheet(page).getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete GitHub?" });
    await expect(confirm).toBeVisible();
    await expectDeleteConfirm(confirm, theme);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
  }
  await context.close();
});

test("[TEC-041] inline field errors show on blur, before any save", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  const name = dialog.getByLabel("Name");
  await name.fill("   ");
  await name.blur();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Enter a name");
  const initials = dialog.getByLabel("Initials");
  await initials.fill("ABCD");
  await initials.blur();
  await expect(initials).toHaveAttribute("aria-invalid", "true");
  await expect(initials).toHaveAccessibleDescription("Keep the initials under 3 characters");
  // Fixing a field clears its error on the next blur.
  await name.fill("GitHub");
  await name.blur();
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await context.close();
});

test("[TEC-035] a failed tile order save reverts only its group; another group's move saves on its own queue", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const frontend = `**/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`;
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const frontendCalls: string[] = [];
  await page.route(frontend, async (route) => {
    frontendCalls.push(route.request().postData() ?? "");
    await held;
    await route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } });
  });
  // Frontend: one move held, a second queued behind it in the same list.
  await tile(page, "React").focus();
  await page.keyboard.press("Alt+ArrowRight");
  await page.keyboard.press("Alt+ArrowRight");
  // AI: a move while Frontend's save is still running.
  const aiSaved = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("AI")}/order`),
  );
  await tile(page, "Claude").focus();
  await page.keyboard.press("Alt+ArrowRight");
  expect((await aiSaved).status()).toBe(200);
  release();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect
    .poll(() => tileNames(page, "Frontend"))
    .toEqual(["Next.js", "React", "TypeScript", "Tailwind CSS", "shadcn/ui"]);
  expect(await tileNames(page, "AI")).toEqual(["OpenAI", "Claude", "Gemini", "MCP"]);
  // The queued Frontend save was dropped with the failed one: the next Frontend move is the next request on that
  // list (a queued save that still ran would reach the network before it, with React one place further).
  expect(frontendCalls.length).toBe(1);
  await page.unroute(frontend);
  const sent: string[][] = [];
  page.on("request", (r) => {
    if (r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`))
      sent.push((r.postDataJSON() as { ids: string[] }).ids);
  });
  const nextSave = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("Frontend")}/order`),
  );
  await tile(page, "Next.js").focus();
  await page.keyboard.press("Alt+ArrowRight");
  expect((await nextSave).status()).toBe(200);
  await page.waitForTimeout(300);
  expect(sent).toEqual([
    ["React", "Next.js", "TypeScript", "Tailwind CSS", "shadcn/ui"].map((n) => techIds.get(n)),
  ]);
  await page.reload();
  await ready(page);
  expect(await tileNames(page, "Frontend")).toEqual([
    "React",
    "Next.js",
    "TypeScript",
    "Tailwind CSS",
    "shadcn/ui",
  ]);
  expect(await tileNames(page, "AI")).toEqual(["OpenAI", "Claude", "Gemini", "MCP"]);
  await context.close();
});

test("[TEC-043] Cancel on a dirty sheet asks the leave dialog; a clean Cancel closes at once", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await sheet(page).getByLabel("Name").fill("GitHub Actions");
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await expect(leaveDialog(page)).toContainText(
    "You changed 1 field on this technology. If you leave now, those changes are lost.",
  );
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(sheet(page).getByLabel("Name")).toHaveValue("GitHub Actions");
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(tile(page, "GitHub")).toBeFocused();
  await tile(page, "GitHub").click();
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(leaveDialog(page)).toHaveCount(0);
  await context.close();
});

test("[TEC-043] navigating away from a dirty sheet asks first: the in-sheet settings link and a page unload", async ({
  browser,
}) => {
  await resetStack(db!, { storage: "none" });
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  await sheet(page).getByLabel("Name").fill("GitHub Actions");
  // A full page unload (reload, close, typed URL) is the browser's own leave prompt (ADM-038).
  let prompted = "";
  page.once("dialog", (d) => {
    prompted = d.type();
    void d.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => prompted).toBe("beforeunload");
  const tab = await context.newPage();
  await serveLogos(tab);
  await tab.goto(`${prodOrigin}/admin/stack?edit=${techIds.get("GitHub")}`);
  await sheet(tab).getByLabel("Name").fill("GitHub Actions");
  const link = sheet(tab).getByRole("link", { name: "Configure Storage" });
  await link.click();
  await expect(leaveDialog(tab)).toBeVisible();
  await leaveDialog(tab).getByRole("button", { name: "Keep editing" }).click();
  await expect(tab).toHaveURL(/\/admin\/stack\?edit=/);
  await expect(sheet(tab).getByLabel("Name")).toHaveValue("GitHub Actions");
  await link.click();
  await leaveDialog(tab).getByRole("button", { name: "Discard changes" }).click();
  await expect(tab).toHaveURL(/\/admin\/settings#storage$/);
  await context.close();
});

test("[TEC-036] a group delete from a stale second tab answers 409: the inline Reload, then the delete", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await fromSecondTab(context, "put", `/groups/${groupIds.get("AI")}/order`, {
    ids: ["OpenAI", "Claude", "Gemini", "MCP"].map((n) => techIds.get(n)!),
    version: await groupVersion("AI"),
  });
  await page.getByRole("button", { name: "AI actions" }).click();
  await page.getByRole("menuitem", { name: "Delete group" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete AI?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  const alert = confirm.getByRole("alert");
  await expect(alert).toContainText("This group changed in another tab.");
  await expect(alert.getByRole("button", { name: "Reload" })).toBeFocused();
  await alert.getByRole("button", { name: "Reload" }).click();
  await expect(alert).toHaveCount(0);
  expect(await tileNames(page, "AI")).toEqual(["OpenAI", "Claude", "Gemini", "MCP"]);
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Group deleted")).toBeVisible();
  await expect(card(page, "AI")).toHaveCount(0);
  await context.close();
});

// ----- 409 from a second tab -----

test("[TEC-041] a save from a stale second tab answers 409: the inline alert's Reload takes focus, after the leave dialog", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await fromSecondTab(context, "put", `/technologies/${techIds.get("GitHub")}`, {
    version: await techVersion("GitHub"),
    technology: {
      name: "GitHub (other tab)",
      groupId: groupIds.get("Tools"),
      monogram: "",
      logoKey: logoKey("github"),
      visible: true,
    },
  });
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByLabel("Initials").fill("GH");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toHaveText(
    /This technology changed in another tab\. Reload to see the latest\./,
  );
  const reload = alert.getByRole("button", { name: "Reload" });
  await expect(reload).toBeFocused();
  await expect(tile(page, "GitHub (other tab)")).toBeVisible();
  // A repeated 409 re-shows it and refocuses Reload.
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(reload).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(dialog.getByLabel("Name")).toHaveValue("GitHub (other tab)");
  await expect(alert).toHaveCount(0);
  await dialog.getByLabel("Initials").fill("GH");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await context.close();
});

test("[TEC-041] a save after a second tab moved the technology to another group: Reload reads the page again and the tile is in its new group", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "GitHub").click();
  await fromSecondTab(context, "put", `/technologies/${techIds.get("GitHub")}`, {
    version: await techVersion("GitHub"),
    technology: {
      name: "GitHub",
      groupId: groupIds.get("AI"),
      monogram: "",
      logoKey: logoKey("github"),
      visible: true,
    },
  });
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByLabel("Initials").fill("GH");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toHaveText(/This technology changed in another tab/);
  const read = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/admin/tech-stack" && r.request().method() === "GET",
  );
  await alert.getByRole("button", { name: "Reload" }).click();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  // The whole page was read again (both groups' order versions changed), not only this technology.
  expect((await read).status()).toBe(200);
  await expect.poll(() => tileNames(page, "Tools")).toEqual(["Figma", "VS Code"]);
  await expect
    .poll(() => tileNames(page, "AI"))
    .toEqual(["Claude", "OpenAI", "Gemini", "MCP", "GitHub"]);
  await expect(dialog.getByLabel("Group")).toHaveValue(groupIds.get("AI")!);
  // The fresh group versions are taken: a tile move in AI saves.
  await dialog.getByRole("button", { name: "Close" }).click();
  const res = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("AI")}/order`),
  );
  await tile(page, "GitHub").focus();
  await page.keyboard.press("Alt+ArrowLeft");
  expect((await res).status()).toBe(200);
  await context.close();
});

test("[TEC-042] a delete from a stale second tab answers 409: Reload keeps the focus after the confirm closes", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await tile(page, "Figma").click();
  await fromSecondTab(context, "put", `/technologies/${techIds.get("Figma")}`, {
    version: await techVersion("Figma"),
    technology: {
      name: "Figma (other tab)",
      groupId: groupIds.get("Tools"),
      monogram: "",
      logoKey: logoKey("figma"),
      visible: true,
    },
  });
  const dialog = page.getByRole("dialog", { name: "Edit technology" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete Figma?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("This technology changed in another tab.");
  await expect(confirm).toBeHidden();
  await expect(alert.getByRole("button", { name: "Reload" })).toBeFocused();
  await expect(tile(page, "Figma (other tab)")).toBeVisible();
  await alert.getByRole("button", { name: "Reload" }).click();
  await expect(dialog.getByLabel("Name")).toHaveValue("Figma (other tab)");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete Figma (other tab)?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("Technology deleted")).toBeVisible();
  await context.close();
});

test("[TEC-036] a rename from a stale second tab answers 409 with the inline Reload", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await fromSecondTab(context, "put", `/groups/${groupIds.get("Tools")}`, {
    version: await groupVersion("Tools"),
    group: { name: "Toolbox" },
  });
  await page.getByRole("button", { name: "Tools actions" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename group" });
  await dialog.getByLabel("Group name").fill("Dev tools");
  await dialog.getByRole("button", { name: "Save" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("This group changed in another tab.");
  await expect(alert.getByRole("button", { name: "Reload" })).toBeFocused();
  await alert.getByRole("button", { name: "Reload" }).click();
  await expect(dialog.getByLabel("Group name")).toHaveValue("Toolbox");
  await dialog.getByLabel("Group name").fill("Dev tools");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Group renamed")).toBeVisible();
  expect(await groupNames(page)).toEqual(["Frontend", "Backend & data", "Dev tools", "AI"]);
  await context.close();
});

test("[TEC-034] a group reorder against a stale order answers 409: reverted and the page read again", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const ids = ["AI", "Frontend", "Backend & data", "Tools"].map((n) => groupIds.get(n)!);
  await fromSecondTab(context, "put", "/groups/order", { ids, version: 1 });
  const res = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await page.getByRole("button", { name: "Reorder Tools" }).focus();
  for (const key of ["Space", "ArrowDown", "Space"]) await page.keyboard.press(key);
  expect((await res).status()).toBe(409);
  await expect(page.getByText("The group order changed in another tab")).toBeVisible();
  await expect.poll(() => groupNames(page)).toEqual(["AI", "Frontend", "Backend & data", "Tools"]);
  // The reload took the current version: the next move saves.
  const next = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/groups/order"));
  await page.getByRole("button", { name: "Reorder AI" }).focus();
  for (const key of ["Space", "ArrowDown", "Space"]) await page.keyboard.press(key);
  expect((await next).status()).toBe(200);
  await context.close();
});

test("[TEC-035] a tile reorder against a stale group version answers 409: reverted and the page read again", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const ids = ["OpenAI", "Claude", "Gemini", "MCP"].map((n) => techIds.get(n)!);
  await fromSecondTab(context, "put", `/groups/${groupIds.get("AI")}/order`, {
    ids,
    version: await groupVersion("AI"),
  });
  const res = page.waitForResponse((r) =>
    r.url().endsWith(`/api/admin/tech-stack/groups/${groupIds.get("AI")}/order`),
  );
  await tile(page, "MCP").focus();
  await page.keyboard.press("Alt+ArrowLeft");
  expect((await res).status()).toBe(409);
  await expect.poll(() => tileNames(page, "AI")).toEqual(["OpenAI", "Claude", "Gemini", "MCP"]);
  await context.close();
});

// ----- Display card -----

test("[TEC-033] the Display switches and the speed select save at once; Scroll speed is disabled while Auto-scroll is off", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  const put = () =>
    page.waitForResponse(
      (r) => r.url().endsWith("/api/admin/tech-stack/settings") && r.request().method() === "PUT",
    );
  let saved = put();
  await display(page).getByRole("switch", { name: "Grayscale until hover" }).click();
  expect((await saved).status()).toBe(200);
  saved = put();
  await display(page).getByLabel("Scroll speed").selectOption("fast");
  expect((await saved).status()).toBe(200);
  saved = put();
  await display(page).getByRole("switch", { name: "Auto-scroll" }).click();
  expect((await saved).status()).toBe(200);
  await expect(display(page).getByLabel("Scroll speed")).toBeDisabled();
  await expect(
    display(page).getByRole("switch", { name: "Auto-scroll" }),
  ).toHaveAccessibleDescription("Logos slide slowly; pauses on hover and for reduced motion.");
  await page.reload();
  await ready(page);
  await expect(display(page).getByRole("switch", { name: "Grayscale until hover" })).toBeChecked();
  await expect(display(page).getByRole("switch", { name: "Auto-scroll" })).not.toBeChecked();
  await expect(display(page).getByLabel("Scroll speed")).toHaveValue("fast");
  await expect(display(page).getByLabel("Scroll speed")).toBeDisabled();
  await context.close();
});

test("[TEC-033] a failed Display save reverts the control and toasts; a 409 reads the settings again", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  await ready(page);
  await page.route("**/api/admin/tech-stack/settings", (route) =>
    route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } }),
  );
  const names = display(page).getByRole("switch", { name: "Show names" });
  await names.click();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect(names).toBeChecked();
  await page.unroute("**/api/admin/tech-stack/settings");
  await fromSecondTab(context, "put", "/settings", {
    version: 1,
    settings: { ...ADMIN_DISPLAY, scrollSpeed: "medium" },
  });
  const res = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/settings"));
  await names.click();
  expect((await res).status()).toBe(409);
  await expect(page.getByText("The display settings changed in another tab")).toBeVisible();
  await expect(names).toBeChecked();
  await expect(display(page).getByLabel("Scroll speed")).toHaveValue("medium");
  const ok = page.waitForResponse((r) => r.url().endsWith("/api/admin/tech-stack/settings"));
  await names.click();
  expect((await ok).status()).toBe(200);
  await expect(names).not.toBeChecked();
  await context.close();
});

test("[TEC-041] offline: the banner in the sheet, Save and Delete disabled; the Display card disabled", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/stack?edit=${techIds.get("GitHub")}`);
  const save = sheet(page).getByRole("button", { name: "Save changes" });
  await expect(save).toBeEnabled();
  await context.setOffline(true);
  await expect(sheet(page).locator('[data-slot="offline-banner"]')).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(sheet(page).getByRole("button", { name: "Delete" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  for (const sw of await display(page).getByRole("switch").all()) await expect(sw).toBeDisabled();
  await expect(display(page).getByLabel("Scroll speed")).toBeDisabled();
  await context.setOffline(false);
  await expect(display(page).getByRole("switch", { name: "Show names" })).toBeEnabled();
  await context.close();
});

// ----- Accessibility -----

test("[TEC-085] axe: the page, the sheet (new and edit), the group dialog, both delete dialogs and the leave dialog, Light and Dark", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/stack");
  const axe = (include?: string) => {
    const builder = new AxeBuilder({ page });
    return (include ? builder.include(include) : builder).analyze();
  };
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/stack`);
    await ready(page);
    expect((await axe()).violations).toEqual([]);
    await page.getByRole("button", { name: "Add technology", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Add technology" })).toBeVisible();
    expect((await axe('[data-slot="tech-sheet"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await tile(page, "GitHub").click();
    await expect(page.getByRole("dialog", { name: "Edit technology" })).toBeVisible();
    expect((await axe('[data-slot="tech-sheet"]')).violations).toEqual([]);
    await sheet(page).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("dialog", { name: "Delete GitHub?" })).toBeVisible();
    expect((await axe('[data-slot="dialog-content"]')).violations).toEqual([]);
    await page
      .getByRole("dialog", { name: "Delete GitHub?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await sheet(page).getByLabel("Name").fill("GitHub!");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    expect((await axe('[data-slot="dialog-content"]')).violations).toEqual([]);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toBeHidden();
    await page.getByRole("button", { name: "Add group" }).click();
    await expect(page.getByRole("dialog", { name: "Add group" })).toBeVisible();
    expect((await axe('[data-slot="dialog-content"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "AI actions" }).click();
    await page.getByRole("menuitem", { name: "Delete group" }).click();
    await expect(page.getByRole("dialog", { name: "Delete AI?" })).toBeVisible();
    expect((await axe('[data-slot="dialog-content"]')).violations).toEqual([]);
    await page.keyboard.press("Escape");
  }
  await context.close();
});
