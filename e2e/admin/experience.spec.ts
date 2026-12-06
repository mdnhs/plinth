import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  experienceEditorFigma as ef,
  experienceListFigma as lf,
} from "../../src/features/experience/components/admin/experience-admin.figma";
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

const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const onlyDesktop = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

const DAY = 24 * 60 * 60 * 1000;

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

const details = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Key contributions" }],
    },
    {
      type: "bulletList",
      content: [
        "Design frontend architectures and reusable component systems.",
        "Build AI workflows with coding agents, MCP, and external tools.",
        "Improve code quality through code reviews and technical guidance.",
      ].map((text) => ({
        type: "listItem",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      })),
    },
  ],
} as RichTextDoc;

/** The three roles of Figma `92:1451` (logos are initials: OD-95), the first as drawn in `2062:8518`. */
function figmaRoles(): (ExperienceSnapshotRow & {
  status: "published" | "draft";
  updatedAt: Date;
})[] {
  const base = {
    location: "Lisbon, Portugal",
    employmentType: "full-time" as const,
    logoKey: null,
    logoVariants: [],
    details,
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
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
      logoKey: "uploads/2026/e2e00000-0000-4000-8000-0000000000aa-w256.webp",
      logoVariants: [
        {
          key: "uploads/2026/e2e00000-0000-4000-8000-0000000000aa-w128.webp",
          width: 128,
          height: 128,
        },
        {
          key: "uploads/2026/e2e00000-0000-4000-8000-0000000000aa-w256.webp",
          width: 256,
          height: 256,
        },
      ],
      summary:
        "Own features end-to-end from planning through deployment, translating business requirements into scalable technical solutions.",
      skills: [
        "Next.js",
        "TypeScript",
        "Design Systems",
        "Frontend Architecture",
        "MCP",
        "Claude Code",
        "AI Agents",
        "Code Review",
      ],
      gallery: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => photo(n, n <= 5 ? `Photo ${n}` : "")),
      metaTitle: "Software Engineer at Kestrel Labs · Alex Rivera",
      metaDescription:
        "Owning features end-to-end at Kestrel Labs: design systems, Next.js and AI-assisted workflows. Lisbon, 2026 – present.",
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
      skills: ["React", "React Native", "Redux"],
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
      skills: ["React"],
      status: "published",
      updatedAt: new Date(Date.now() - 21 * DAY),
    },
  ];
}

async function resetExperience(target: Db, storage: "none" | "configured" = "configured") {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(experienceSlugRedirect);
  await target.delete(experience);
  await target.delete(experienceOrder);
  ids.length = 0;
  for (const [position, role] of figmaRoles().entries()) {
    const { status, updatedAt, ...snapshot } = role;
    const [row] = await target
      .insert(experience)
      .values({ ...snapshot, status, position, publishedAt: updatedAt, updatedAt, detailsText: "" })
      .returning({ id: experience.id });
    ids.push(row!.id);
  }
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

async function openPage(browser: import("@playwright/test").Browser, path: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signIn(context);
  const page = await context.newPage();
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

test.afterAll(async ({ playwright }) => {
  if (db && owner) {
    // Delete the roles through the API so the cached public reads (tag `experience`, the admin nav count, the SEO
    // rule) are revalidated; direct row deletes would leave them stale for the next spec files.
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
  onlyDesktop(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetExperience(db!);
});

/** After a theme reload: the page (and, on the editor, the lazy rich text editor) has rendered. */
async function ready(page: Page) {
  await expect(page.locator("main h1").filter({ visible: true })).toBeVisible();
  if (page.url().includes("/admin/experience/")) {
    await expect(page.locator('[data-slot="rich-text-document"]')).toBeVisible();
  }
}

/**
 * Hides the sticky topbar and the floating SaveBar before a card's pixel comparison: cards taller than the viewport
 * are captured while scrolling, and both overlays would paint over them.
 */
async function hideOverlays(page: Page) {
  await page.addStyleTag({
    content:
      '[data-testid="experience-save-bar"], main ~ *, .sticky.top-0 { visibility: hidden !important; }',
  });
}

/** Card corners (radius 14): Figma clips the Shadow/sm corner rows differently (measured 22 to 27 per corner). */
const CARD_CORNERS = 28;

const listCard = (page: Page) => page.locator('[data-slot="experience-list-card"]');

test("[EXP-030] the list matches Figma 92:1451 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  await expect(page.getByRole("heading", { name: "Experience", level: 1 })).toBeVisible();
  const rows = page.locator('[data-slot="experience-row"]');
  await expect(rows).toHaveCount(3);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-header"]'),
      lf.header,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-header"] h1'),
      lf.title,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-header"] p'),
      lf.description,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-actions"]'),
      lf.actions,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-toolbar"]'),
      lf.toolbar,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-search"]'),
      lf.search,
      theme,
    );
    await expectMatchesFigma(listCard(page), lf.card, theme);
    await expectMatchesFigma(page.locator('[data-slot="experience-list-head"]'), lf.head, theme);
    await expectMatchesFigma(rows.nth(0), lf.row, theme);
    await expectMatchesFigma(rows.nth(2), lf.lastRow, theme);
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-lead"]'),
      lf.lead,
      theme,
    );
    await expectMatchesFigma(rows.nth(1).locator('[data-slot="logo-tile"]'), lf.initials, theme);
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-role"]'),
      lf.role,
      theme,
    );
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-role"] span').first(),
      lf.roleTitle,
      theme,
    );
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-role"] span').nth(1),
      lf.roleMeta,
      theme,
    );
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-period"]'),
      lf.period,
      theme,
    );
    await expectMatchesFigma(rows.nth(0).getByText("Present", { exact: true }), lf.present, theme);
    await expectMatchesFigma(
      rows.nth(0).locator('[data-slot="experience-row-actions"]'),
      lf.actionsCell,
      theme,
    );
    await expectMatchesFigma(
      rows.nth(0).getByRole("link", { name: /^Edit / }),
      lf.iconButton,
      theme,
    );
    await expectMatchesFigma(
      rows.nth(0).getByRole("button", { name: /More actions/ }),
      lf.iconButton,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="experience-list-footnote"]'),
      lf.footnote,
      theme,
    );
    await rows.nth(1).hover();
    await expectMatchesFigma(rows.nth(1), lf.hoverRow, theme);
    await page.mouse.move(0, 0);
  }
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="experience-list-header"]'),
    "experience-list-header",
    {
      iconBudget: 12,
    },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="experience-list-toolbar"]'),
    "experience-list-toolbar",
    {
      // Measured 20: the 16px search icon and the count pills' edges after the tab widths were pinned.
      iconBudget: 13,
    },
  );
  await rows.nth(1).hover();
  await expectScreenshotMatchesFigma(listCard(page), "experience-list-card", {
    // The logos are sample images in Figma (KL drawn as initials, HS as blue uploads); here row 1 has an uploaded
    // logo without a stored object and rows 2 and 3 show initials (OD-95), so all three tiles are masked and the
    // initials tile is strict above.
    cornerCap: CARD_CORNERS,
    maskElements: [
      rows.nth(0).locator('[data-slot="logo-tile"]'),
      rows.nth(1).locator('[data-slot="logo-tile"]'),
      rows.nth(2).locator('[data-slot="logo-tile"]'),
    ],
    // Measured 209 for nine icons (three handles, three 22px pencil-edit-02, three more-horizontal): 8 + 9 x 23.
    iconBudget: 23,
  });
  await context.close();
});

test("[EXP-031] the row menu matches Figma 116:5653 (strict, visual)", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await page
      .locator('[data-slot="experience-row"]')
      .first()
      .getByRole("button", { name: /More actions/ })
      .click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expectMatchesFigma(menu, lf.menu, theme);
    await page.keyboard.press("Escape");
  }
  await applyTheme(page, light);
  await ready(page);
  await page
    .locator('[data-slot="experience-row"]')
    .first()
    .getByRole("button", { name: /More actions/ })
    .click();
  const menu = page.getByRole("menu");
  // Figma draws "View on site" highlighted.
  await menu.getByRole("menuitem", { name: "View on site" }).hover();
  // Measured 96 outside the corners for four compared 16px icons (8 + 5 x 18 = 98 with the masked one counted).
  await expectScreenshotMatchesFigma(menu, "experience-row-menu", {
    // Figma's Delete row shows a pencil icon (instance default); the app uses delete-02 as in the Danger zone.
    maskElements: [menu.getByRole("menuitem", { name: "Delete" }).locator("svg")],
    iconBudget: 18,
  });
  await context.close();
});

test("[EXP-032] a keyboard reorder is saved and survives a reload", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  const handle = page.getByRole("button", { name: "Reorder Jr. Software Engineer" });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Jr. Software Engineer, position 2 of 3")).toBeAttached();
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/experience/order") && r.status() === 200,
  );
  await page.keyboard.press("Space");
  await saved;
  await page.reload();
  await expect(page.locator('[data-slot="experience-row"]').nth(1)).toContainText(
    "Jr. Software Engineer",
  );
  await context.close();
});

test("[EXP-032] a pointer drag on the handle reorders and saves", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  const rows = page.locator('[data-slot="experience-row"]');
  const handle = page.getByRole("button", { name: "Reorder Jr. Software Engineer" });
  const from = (await handle.boundingBox())!;
  const to = (await rows.nth(0).boundingBox())!;
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/experience/order") && r.status() === 200,
  );
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 9, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await saved;
  await page.reload();
  await expect(rows.nth(0)).toContainText("Jr. Software Engineer");
  await context.close();
});

test("[EXP-034] the edit header matches Figma 105:4597 (strict, visual)", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const header = page.locator('[data-slot="experience-edit-header"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(header, ef.headerGroup, theme);
    await expectMatchesFigma(
      header.getByRole("link", { name: "All experience" }),
      ef.backLink,
      theme,
    );
    await expectMatchesFigma(header.locator("h1"), ef.pageTitle, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(header.locator("h1")).toHaveText("Software Engineer · Kestrel Labs");
  await expectScreenshotMatchesFigma(header, "experience-edit-header", { iconBudget: 12 });
  await context.close();
});

async function editorCard(page: Page, slot: string) {
  const card = page.getByTestId(slot);
  await card.scrollIntoViewIfNeeded();
  return card;
}

test("[EXP-035] the Basics card matches Figma 100:5203 (strict, visual)", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const card = await editorCard(page, "experience-basics-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.basics }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-card-header"]'),
      ef.header,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="experience-card-body"]'), ef.body, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-row"]').first(),
      ef.fieldRow,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="experience-toggle"]'), ef.toggle, theme);
    await expectMatchesFigma(card.locator('[data-slot="experience-logo-row"]'), ef.logoRow, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "experience-basics", {
    // The card's 14px corners (with Shadow/sm) are clipped differently by Figma and Chrome (measured 20 to 27 pixels
    // per corner and a few beyond each corner zone), so only the body is compared; the header pattern is strict.
    maskOutside: card.locator('[data-slot="experience-card-body"]'),
    // The card's bottom corners reach into the body box: measured 12 to 15 pixels past the arc bands.
    extraBudget: 8,
    // Masked: the sample logo (an uploaded image in Figma), the dashed logo row (Chrome's dash pattern differs from
    // Figma's; its box, radius and padding are strict) and the switch (its own baseline in e2e/design-system/switch).
    // The three calendar-03 icons are two-tone in Figma (`foreground` dots); the Hugeicons glyph is one colour.
    maskElements: [
      card.locator('[data-slot="experience-logo-row"]'),
      card.locator('[data-slot="switch"]').first(),
      card.getByLabel("Start date").locator("xpath=preceding-sibling::span"),
      card.getByLabel("End date").locator("xpath=preceding-sibling::span"),
    ],
    // Measured 59 for location-01 and the select chevron plus the body's bottom corners (8 + 2 x 22 + 8 = 60).
    cornerCap: CARD_CORNERS,
    iconBudget: 22,
  });
  await context.close();
});

test("[EXP-036] the Content card matches Figma 100:5230 (strict, visual)", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const card = await editorCard(page, "experience-content-card");
  await expect(card.locator('[data-slot="rich-text-document"]')).toBeVisible();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.content }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-skills-box"]'),
      ef.chipBox,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="experience-slug-box"]'), ef.slugBox, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-slug-box"] > span'),
      ef.slugPrefix,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "experience-content", {
    // The card's 14px corners (with Shadow/sm) are clipped differently by Figma and Chrome (measured 20 to 27 pixels
    // per corner and a few beyond each corner zone), so only the body is compared; the header pattern is strict.
    maskOutside: card.locator('[data-slot="experience-card-body"]'),
    // The card's bottom corners reach into the body box: measured 12 to 15 pixels past the arc bands.
    extraBudget: 8,
    // Masked, each strict above or covered by its own baseline: the rich text field (rich-text.spec, 100:5236, drawn
    // with the caret in a list item), the chip input (drawn focused with "Rea" typed), the suggestions (pill widths
    // follow the label text) and the slug box (its prefix is the site host, alexrivera.dev in Figma).
    maskElements: [
      card.locator('[data-slot="rich-text-field"], [data-slot="rich-text-loading"]').first(),
      card.locator('[data-slot="experience-skills"]'),
      card.locator('[data-slot="experience-slug"]'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 8,
  });
  await context.close();
});

test("[EXP-037] the Gallery card matches Figma 153:1113 (strict, visual outside the photo grid)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const card = await editorCard(page, "experience-gallery-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.gallery }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-card-body"]'),
      ef.galleryBody,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="experience-dropzone"]'), ef.dropzone, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-dropzone"] > span').first(),
      ef.dropIcon,
      theme,
    );
    await expectMatchesFigma(
      card.locator('[data-slot="experience-gallery-label"]'),
      ef.galleryLabel,
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await expect(card.locator('[data-slot="gallery-item"]')).toHaveCount(8);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "experience-gallery", {
    // The card's 14px corners (with Shadow/sm) are clipped differently by Figma and Chrome (measured 20 to 27 pixels
    // per corner and a few beyond each corner zone), so only the body is compared; the header pattern is strict.
    maskOutside: card.locator('[data-slot="experience-card-body"]'),
    // The card's bottom corners reach into the body box: measured 12 to 15 pixels past the arc bands.
    extraBudget: 8,
    // The grid shows Figma's mixed states (hover, drop slot, lifted, uploading, error) over photos; each tile state
    // is compared to its own 152:6663 variant in e2e/design-system/experience-gallery-item.spec.ts.
    // The dropzone is strict above: its 44px tile and button sit on Figma's half-pixel row (y 21.5) and its dashed
    // stroke follows Chrome's dash pattern.
    maskElements: [
      card.locator('[data-slot="experience-gallery-grid"]'),
      card.locator('[data-slot="experience-dropzone"]'),
    ],
    cornerCap: CARD_CORNERS,
    iconBudget: 8,
  });
  await context.close();
});

test("[EXP-039] the Search & sharing card matches Figma 2093:16885 (strict, visual)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const card = await editorCard(page, "experience-sharing-card");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.sharing }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-card-header"]'),
      ef.headerTitleOnly,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="experience-share"]'), ef.shareCard, theme);
    await expectMatchesFigma(card.getByTestId("experience-og-card"), ef.ogCard, theme);
    await expectMatchesFigma(card.locator('[data-slot="experience-og-image"]'), ef.ogImage, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "experience-sharing", {
    // The card's 14px corners (with Shadow/sm) are clipped differently by Figma and Chrome (measured 20 to 27 pixels
    // per corner and a few beyond each corner zone), so only the body is compared; the header pattern is strict.
    maskOutside: card.locator('[data-slot="experience-card-body"]'),
    // The card's bottom corners reach into the body box: measured 12 to 15 pixels past the arc bands.
    extraBudget: 8,
    // The default OG image draws the Marketing background pattern (vector art, 2041:5291); its text is strict above.
    maskElements: [card.locator('[data-slot="experience-og-image"]')],
    cornerCap: CARD_CORNERS,
    // Measured 36: the 16px upload-04 icon (8 + 20 + 8).
    iconBudget: 20,
  });
  await context.close();
});

test("[EXP-040] the Visibility and Danger zone cards match Figma 100:5305 / 100:5319 (strict, visual)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const card = await editorCard(page, "experience-visibility-card");
  const danger = page.getByTestId("experience-danger-zone");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, { ...ef.card, ...ef.visibility }, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="experience-card-header"]'),
      ef.headerTitleOnly,
      theme,
    );
    await expectMatchesFigma(danger, ef.danger, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(card, "experience-visibility", {
    // The card's 14px corners (with Shadow/sm) are clipped differently by Figma and Chrome (measured 20 to 27 pixels
    // per corner and a few beyond each corner zone), so only the body is compared; the header pattern is strict.
    maskOutside: card.locator('[data-slot="experience-card-body"]'),
    // The card's bottom corners reach into the body box: measured 12 to 15 pixels past the arc bands.
    extraBudget: 8,
    // The switches have their own baseline (e2e/design-system/switch.spec.ts).
    maskElements: [
      card.locator('[data-slot="switch"]').first(),
      card.locator('[data-slot="switch"]').nth(1),
    ],
    cornerCap: CARD_CORNERS,
  });
  await expectScreenshotMatchesFigma(danger, "experience-danger", {
    // The destructive-bordered 14px corners differ by up to 30 pixels (the corner budget is 2r = 28), and the rest
    // of the card is text and fill, so the pixel layer compares the Delete button; the card is strict above.
    maskOutside: danger.getByRole("button", { name: "Delete" }),
    // The trash glyph differs in 86 pixels of its 10x14 box (Figma's delete-02 instance vs the Hugeicons glyph);
    // it is masked and its size and colour are strict.
    maskElements: [danger.getByRole("button", { name: "Delete" }).locator("svg")],
  });
  await context.close();
});

test("[EXP-041] the preview column matches Figma 100:5325 / 100:5355 (strict, visual)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const preview = page.getByTestId("experience-live-preview");
  const readyCard = page.getByTestId("experience-ready");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(preview, ef.preview, theme);
    await expectMatchesFigma(preview.locator(":scope > div").first(), ef.previewHeader, theme);
    await expectMatchesFigma(preview.locator(":scope > div").nth(1), ef.stage, theme);
    await expectMatchesFigma(page.getByTestId("experience-preview-card"), ef.previewCard, theme);
    await expectMatchesFigma(preview.locator(":scope > div").nth(2), ef.previewFooter, theme);
    await expectMatchesFigma(readyCard, ef.ready, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await hideOverlays(page);
  await expectScreenshotMatchesFigma(preview, "experience-live-preview", {
    // The sample logo is an image in Figma; the skill chips' widths follow their labels (chip box strict above).
    maskElements: [
      preview.locator('[data-slot="logo-tile"]'),
      preview.locator('[data-slot="preview-chips"]'),
    ],
    cornerCap: CARD_CORNERS,
    // Measured 100 for the laptop, smartphone and refresh icons (8 + 3 x 31 = 101); mutation: no icons fails.
    iconBudget: 31,
  });
  // Measured 100 for the six 16px check / alert icons (8 + 6 x 16 = 104).
  await expectScreenshotMatchesFigma(readyCard, "experience-ready", {
    cornerCap: CARD_CORNERS,
    iconBudget: 16,
  });
  // Typing updates the preview without a request (EXP-041).
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.getByLabel("Role").filter({ visible: true }).fill("Staff Engineer");
  await expect(page.getByTestId("experience-preview-card")).toContainText("Staff Engineer");
  expect(requests.filter((u) => u.includes("/api/"))).toEqual([]);
  await context.close();
});

test("[EXP-042] create, save a draft, publish, and read the role from the public API", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await openPage(browser, "/admin/experience/new");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New experience");
  await page
    .getByLabel("Role", { exact: true })
    .filter({ visible: true })
    .fill("Platform Engineer");
  await page.getByLabel("Company", { exact: true }).filter({ visible: true }).fill("E2E Northwind");
  await page.getByLabel("Start date").filter({ visible: true }).fill("2024-03");
  await page.getByRole("switch", { name: "I currently work here" }).click();
  await page.getByLabel("Summary").filter({ visible: true }).fill("Runs the platform.");
  const bar = page.getByTestId("experience-save-bar").filter({ visible: true });
  await bar.getByRole("button", { name: "Save draft" }).click();
  // The "Draft saved" toast sits above the SaveBar (ADM-035), so Publish is clickable at once. Measured as soon as
  // the toast shows: it dismisses itself after TOAST_DURATION (5 s), which the checks below can outlast under load.
  const savedToast = page.getByText("Draft saved");
  await expect(savedToast).toBeVisible();
  const toastBox = (await savedToast.boundingBox())!;
  const publish = bar.getByRole("button", { name: "Publish" });
  const publishBox = (await publish.boundingBox())!;
  expect(toastBox.y + toastBox.height).toBeLessThan(publishBox.y);
  await publish.click({ trial: true, timeout: 2_000 });
  // The URL becomes the role's edit page; the same editor stays mounted (history.replaceState).
  await expect(page).toHaveURL(/\/admin\/experience\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Draft · never published").filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel("Detail page URL").filter({ visible: true })).toHaveValue(
    "e2e-northwind",
  );
  // A draft is not public.
  expect((await page.request.get(`${prodOrigin}/api/experience/e2e-northwind`)).status()).toBe(404);
  await publish.click();
  await expect(
    page.getByText(/Live on the site · last published/).filter({ visible: true }),
  ).toBeVisible();
  const pub = await page.request.get(`${prodOrigin}/api/experience/e2e-northwind`);
  expect(pub.status()).toBe(200);
  expect((await pub.json()).role).toBe("Platform Engineer");
  await context.close();
});

test("[EXP-034] list -> Add -> Save draft -> All experience -> Add shows an empty form and the new row", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await openPage(browser, "/admin/experience");
  await page.getByRole("link", { name: "Add experience" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/experience\/new$/);
  const role = page.getByLabel("Role", { exact: true }).filter({ visible: true });
  await role.fill("Kept Alive Engineer");
  await page
    .getByLabel("Company", { exact: true })
    .filter({ visible: true })
    .fill("E2E Activity Co");
  await page
    .getByTestId("experience-save-bar")
    .filter({ visible: true })
    .getByRole("button", { name: "Save draft" })
    .click();
  await expect(page).toHaveURL(/\/admin\/experience\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "All experience" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/experience$/);
  await expect(
    page.getByRole("row").filter({ hasText: "Kept Alive Engineer" }).filter({ visible: true }),
  ).toHaveCount(1);
  await page.getByRole("link", { name: "Add experience" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/experience\/new$/);
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(
    "New experience",
  );
  await expect(page.getByLabel("Role", { exact: true }).filter({ visible: true })).toHaveValue("");
  await context.close();
});

test("[EXP-042] the SaveBar shows the dirty count and leaving asks Leave without saving?", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await page.getByLabel("Location").fill("Porto, Portugal");
  await page.getByLabel("Role").filter({ visible: true }).fill("Staff Engineer");
  const bar = page.locator('[data-slot="admin-save-bar"]');
  await expect(bar).toContainText("Unsaved changes");
  await expect(bar).toContainText("2 fields edited");
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Overview" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Leave without saving?");
  await expect(dialog).toContainText(
    "You changed 2 fields on this role. If you leave now, those changes are lost.",
  );
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Role").filter({ visible: true })).toHaveValue("Staff Engineer");
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Overview" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await context.close();
});

test("[EXP-043] a save from a second tab answers 409 and keeps the edits", async ({ browser }) => {
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const second = await context.newPage();
  await second.goto(`${prodOrigin}/admin/experience/${ids[0]}`);
  await second.getByLabel("Location").fill("Porto, Portugal");
  await second
    .getByTestId("experience-save-bar")
    .getByRole("button", { name: "Save draft" })
    .click();
  await expect(second.getByText("Draft saved")).toBeVisible();
  await page.getByLabel("Role").filter({ visible: true }).fill("Staff Engineer");
  await page.getByTestId("experience-save-bar").getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText(/changed in another tab/)).toBeVisible();
  await expect(page.getByLabel("Role").filter({ visible: true })).toHaveValue("Staff Engineer");
  await context.close();
});

test("[EXP-038] a photo over 5 MB becomes an Error tile without uploading", async ({ browser }) => {
  await resetExperience(db!, "configured");
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  const presigns: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/admin/storage/presign")) presigns.push(r.url());
  });
  await ready(page);
  await page.getByLabel("Upload photos").setInputFiles({
    name: "team-dinner.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(Math.round(8.2 * 1024 * 1024)),
  });
  // One upload queue feeds both layouts; the desktop card is the visible one at 1440.
  const tile = page.getByTestId("experience-gallery-card").getByTestId("gallery-item-error");
  await expect(tile).toContainText("Upload failed · 8.2 MB");
  await expect(tile).toContainText("Max 5 MB — try a smaller file");
  expect(presigns).toEqual([]);
  await context.close();
});

test("[EXP-012] without storage the uploads are off with the Settings alert, and presign answers 409", async ({
  browser,
}) => {
  await resetExperience(db!, "none");
  const { context, page } = await openPage(browser, `/admin/experience/${ids[0]}`);
  await expect(page.getByRole("link", { name: "Configure Storage" })).toHaveAttribute(
    "href",
    "/admin/settings#storage",
  );
  await expect(page.getByRole("button", { name: "Upload photos" })).toBeDisabled();
  await expect(
    page.getByTestId("experience-logo-row").getByRole("button", { name: "Replace" }),
  ).toBeDisabled();
  const presign = await context.request.post(`${prodOrigin}/api/admin/storage/presign`, {
    headers: { origin: prodOrigin },
    data: { contentType: "image/png", size: 1000 },
  });
  expect(presign.status()).toBe(409);
  expect((await presign.json()).error.code).toBe("storage_not_configured");
  await context.close();
});

test("[EXP-010] an SVG logo is rasterised in the browser, only a PNG is uploaded, and the WebP variant shows", async ({
  browser,
}) => {
  await resetExperience(db!, "configured");
  const { context, page } = await openPage(browser, `/admin/experience/${ids[1]}`);
  // Storage is fictional here (no R2): the browser's storage traffic is answered by the test; the server's raster
  // pipeline for the same PNG is covered by the route tests (experience-routes.db.test.ts).
  const presignBodies: unknown[] = [];
  const putBodies: Buffer[] = [];
  const processBodies: unknown[] = [];
  const webp = await sharp({
    create: {
      width: 128,
      height: 128,
      channels: 4,
      background: { r: 29, g: 78, b: 216, alpha: 1 },
    },
  })
    .webp()
    .toBuffer();
  await page.route("**/api/admin/storage/presign", async (route) => {
    presignBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        key: "uploads/2026/e2e00000-0000-4000-8000-0000000000bb.png",
        url: `${prodOrigin}/e2e-put/logo`,
        headers: { "content-type": "image/png" },
      },
    });
  });
  await page.route("**/e2e-put/**", async (route) => {
    putBodies.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    await route.fulfill({ status: 200, body: "" });
  });
  await page.route("**/api/admin/experience/media/process", async (route) => {
    processBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        kind: "logo",
        key: "uploads/2026/e2e00000-0000-4000-8000-0000000000bb-w256.webp",
        variants: [
          {
            key: "uploads/2026/e2e00000-0000-4000-8000-0000000000bb-w128.webp",
            width: 128,
            height: 128,
          },
          {
            key: "uploads/2026/e2e00000-0000-4000-8000-0000000000bb-w256.webp",
            width: 256,
            height: 256,
          },
        ],
        width: 1024,
        height: 512,
      },
    });
  });
  await page.route("**/e2e-media/**", (route) =>
    route.fulfill({ body: webp, contentType: "image/webp" }),
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect width="200" height="100" fill="#1d4ed8"/><script>window.__svgRan = true</script></svg>`;
  await ready(page);
  await page.getByLabel("Upload company logo").setInputFiles({
    name: "halcyon-logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(svg),
  });
  const logo = page.getByTestId("experience-logo-row");
  await expect(logo).toContainText("halcyon-logo.svg");
  await expect(logo.getByRole("img", { name: "Company logo" })).toHaveAttribute(
    "src",
    /-w128\.webp$/,
  );
  await expect(logo).toContainText("halcyon-logo.svg");
  expect(presignBodies).toHaveLength(1);
  expect((presignBodies[0] as { contentType: string }).contentType).toBe("image/png");
  expect(putBodies).toHaveLength(1);
  expect([...putBodies[0]!.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(putBodies[0]!.toString("utf8")).not.toContain("<svg");
  const meta = await sharp(putBodies[0]!).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["png", 1024, 512]);
  expect(processBodies).toEqual([
    { key: "uploads/2026/e2e00000-0000-4000-8000-0000000000bb.png", kind: "logo" },
  ]);
  expect(await page.evaluate(() => (window as { __svgRan?: boolean }).__svgRan)).toBeUndefined();
  await context.close();
});

test("[EXP-085] the list, editor, row menu and delete dialog have no axe violations (Light, Dark)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/experience");
  for (const theme of themes.slice(0, 2)) {
    await page.goto(`${prodOrigin}/admin/experience`);
    await applyTheme(page, theme);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page
      .locator('[data-slot="experience-row"]')
      .first()
      .getByRole("button", { name: /More actions/ })
      .click();
    await expect(page.getByRole("menu")).toBeVisible();
    // The portalled menu sits outside the landmarks by design (Radix), so it is scanned on its own.
    expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual(
      [],
    );
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations,
    ).toEqual([]);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await page.goto(`${prodOrigin}/admin/experience/${ids[0]}`);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await context.close();
});
