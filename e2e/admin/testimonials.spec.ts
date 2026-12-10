import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { QuoteDownIcon } from "@hugeicons/core-free-icons";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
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
import { sectionsFigma } from "../../src/features/sections/components/sections.figma";
import {
  testimonialsListFigma as lf,
  testimonialsSheetFigma as sf,
} from "../../src/features/testimonials/components/admin/testimonials-admin.figma";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
import { dialogFigma } from "../../src/shared/ui/dialog/dialog.figma";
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
import {
  ADMIN_TESTIMONIALS,
  generatedPhoto,
  type FixtureTestimonial,
} from "../fixtures/testimonials/admin";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// `/admin/testimonials` is undrawn (OD-231): strict layer only against the nearest drawn looks (values and node ids in
// `testimonials-admin.figma.ts`). Drawn, with a pixel baseline: the Sections row `91:1592` (live-order block `121:7069`
// strict). The admin fixture is the drawn three cards (OD-238).
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
const ids: string[] = [];

const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;
/** A fictional https storage base (the media URL builders refuse a plain http base); answered by the test. */
const MEDIA_BASE = "https://e2e-media.example.test";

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

async function resetTestimonials(
  target: Db,
  options: { storage?: "none" | "configured"; rows?: FixtureTestimonial[] } = {},
) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(testimonials);
  await target.delete(testimonialsOrder);
  ids.length = 0;
  for (const [position, row] of (options.rows ?? ADMIN_TESTIMONIALS).entries()) {
    const [inserted] = await target
      .insert(testimonials)
      .values({ ...structuredClone(row), position })
      .returning({ id: testimonials.id });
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

async function openPage(browser: Browser, path: string) {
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
    // Delete through the API so the cached public read (tag `testimonials`) is revalidated.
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
    await setStorage(db, "none").catch(() => {});
    await resetLayout(db).catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  only1440(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetTestimonials(db!);
});

async function resetLayout(target: Db, sections = HOMEPAGE_LAYOUT_DEFAULTS) {
  await target
    .insert(homepageLayout)
    .values({ id: 1, sections: sections.map((s) => ({ ...s })), version: 1 })
    .onConflictDoUpdate({
      target: homepageLayout.id,
      set: { sections: sections.map((s) => ({ ...s })) },
    });
}

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Testimonials", level: 1 })).toBeVisible();
}

const rows = (page: Page) => page.locator('[data-slot="testimonial-row"]');
const sheet = (page: Page) => page.locator('[data-slot="testimonial-sheet"]');
const field = (page: Page, slot: string) =>
  sheet(page).locator(`[data-slot="testimonial-field-${slot}"]`);
const liveRegion = (page: Page) => page.locator('[data-slot="testimonials-live-region"]');
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });
const editButtons = (page: Page, name: string) =>
  page.getByRole("button", { name: `Edit testimonial from ${name}` });

async function openFirst(page: Page) {
  await editButtons(page, "Teammate name").first().click();
  await expect(sheet(page)).toBeVisible();
}

/** The quote of row `i` as stored by the fixture. */
const fixtureQuote = (i: number) => ADMIN_TESTIMONIALS[i]!.quote;

test("[TST-030] the list in the 97:2996 look: header, card and rows with avatar tints (strict Light/Dark/violet)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await expect(rows(page)).toHaveCount(3);
  const row = rows(page).first();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    const header = page.locator('[data-slot="testimonials-list-header"]');
    await expectMatchesFigma(header, lf.header, theme);
    await expectMatchesFigma(header.locator("h1"), lf.title, theme);
    await expectMatchesFigma(header.locator("p"), lf.description, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="testimonials-list-actions"]'),
      lf.actions,
      theme,
    );
    await expectMatchesFigma(
      header.getByRole("button", { name: "Add testimonial" }),
      lf.add,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="testimonials-list-card"]'), lf.card, theme);
    // The drawn 76 row has no stroke: the last row (the others add the 1px separator below them).
    await expectMatchesFigma(rows(page).last(), lf.row, theme);
    await expect(row).toHaveCSS("border-bottom-width", "1px");
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-handle"]'), lf.handle, theme);
    const avatars = page.locator('[data-slot="testimonial-row-avatar"] [data-slot="avatar"]');
    await expectMatchesFigma(avatars.nth(0), lf.avatar, theme);
    await expectMatchesFigma(avatars.nth(1), lf.avatarWarning, theme);
    await expectMatchesFigma(avatars.nth(2), lf.avatarMuted, theme);
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-text"]'), lf.text, theme);
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-name"]'), lf.name, theme);
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-role"]'), lf.role, theme);
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-quote"]'), lf.quote, theme);
    await expectMatchesFigma(row.locator('[data-slot="status-badge"]'), lf.badge, theme);
    await expectMatchesFigma(row.locator('[data-slot="testimonial-row-edit"]'), lf.edit, theme);
  }
  await expect(page.getByRole("heading", { name: "Testimonials", level: 1 })).toBeVisible();
  await expect(
    page.getByText(
      "Quotes from teammates and clients. Short entries edit in a side panel — no page change.",
    ),
  ).toBeVisible();
  // Breadcrumb Content / Testimonials.
  const crumb = page.locator('[data-slot="admin-topbar-breadcrumb"]').filter({ visible: true });
  await expect(crumb).toContainText("Content");
  await expect(crumb).toContainText("Testimonials");
  const initials = page.locator('[data-slot="testimonial-row-avatar"]');
  await expect(initials.nth(0)).toHaveText("HS");
  await expect(initials.nth(1)).toHaveText("PD");
  await expect(initials.nth(2)).toHaveText("PO");
  await expect(row.locator('[data-slot="testimonial-row-name"]')).toHaveText("Teammate name");
  await expect(row.locator('[data-slot="testimonial-row-role"]')).toHaveText(
    "Engineering Lead · Halcyon",
  );
  const quote = row.locator('[data-slot="testimonial-row-quote"]');
  await expect(quote).toHaveText(fixtureQuote(0));
  // One line, truncated with an ellipsis.
  await expect(quote).toHaveCSS("text-overflow", "ellipsis");
  await expect(quote).toHaveCSS("white-space", "nowrap");
  await expect(row).toContainText("Published");
  await expect(editButtons(page, "Client name")).toBeVisible();
  for (const role of ["tablist", "searchbox", "checkbox"])
    await expect(page.getByRole(role as "tablist")).toHaveCount(0);
  await context.close();
});

test("[TST-030] hiding a testimonial shows it as Draft in the list", async ({ browser }) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openFirst(page);
  await sheet(page).getByRole("switch", { name: "Show on site" }).click();
  await sheet(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(rows(page).first()).toContainText("Draft");
  await page.reload();
  await expect(rows(page).first()).toContainText("Draft");
  await expect(rows(page).nth(1)).toContainText("Published");
  await context.close();
});

test("[TST-034] the edit sheet in the 97:3186 frame (strict Light/Dark/violet)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    // The first field takes focus on open; its ring is not part of the drawn box.
    await sheet(page).evaluate((el) => (el as HTMLElement).focus());
    await expectMatchesFigma(sheet(page), sf.sheet, theme);
    expect((await sheet(page).boundingBox())!.x).toBe(1440 - 480);
    await expectMatchesFigma(
      page.locator('[data-slot="testimonial-sheet-header"]'),
      sf.header,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="testimonial-sheet-title"]'),
      sf.title,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="testimonial-sheet-description"]'),
      sf.description,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="testimonial-sheet-close"]'),
      sf.close,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="testimonial-sheet-body"]'), sf.body, theme);
    const quote = field(page, "quote");
    await expectMatchesFigma(quote.locator('[data-slot="textarea-field"]'), sf.quoteField, theme);
    await expectMatchesFigma(
      quote.locator('[data-slot="textarea-counter"]'),
      sf.quoteCounter,
      theme,
    );
    await expectMatchesFigma(quote.locator("textarea"), sf.quoteBox, theme);
    for (const slot of ["name", "role", "company"]) {
      const input = field(page, slot).locator('[data-slot="input-field"]');
      await expectMatchesFigma(input, sf.field, theme);
      await expectMatchesFigma(input.locator("label").first(), sf.fieldLabel, theme);
      await expectMatchesFigma(input.locator("input"), sf.box, theme);
    }
    await expectMatchesFigma(
      field(page, "initials").locator('[data-slot="input-field"]'),
      sf.fieldWithHelper,
      theme,
    );
    await expectMatchesFigma(
      field(page, "initials").locator('[data-slot="input-helper"]'),
      sf.helper,
      theme,
    );
    await expectMatchesFigma(field(page, "show"), sf.show, theme);
    await expectMatchesFigma(field(page, "show").getByRole("switch"), sf.switch, theme);
    const footer = page.locator('[data-slot="testimonial-sheet-footer"]');
    await expectMatchesFigma(footer, sf.footer, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Delete" }), sf.delete, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Cancel" }), sf.cancel, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Save changes" }), sf.save, theme);
  }
  const dialog = page.getByRole("dialog", { name: "Edit testimonial" });
  await expect(dialog).toHaveAccessibleDescription("Changes publish when you click Save.");
  await expect(dialog.getByLabel("Quote")).toHaveValue(fixtureQuote(0));
  await expect(dialog.getByLabel("Quote")).toHaveAttribute("rows", "4");
  await expect(field(page, "quote").locator('[data-slot="textarea-counter"]')).toHaveText(
    `${[...fixtureQuote(0)].length} / 400`,
  );
  await expect(field(page, "quote")).toContainText(
    "Two or three sentences read best. The site adds the quote marks.",
  );
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Teammate name");
  await expect(dialog.getByLabel("Role")).toHaveValue("Engineering Lead");
  await expect(dialog.getByLabel("Role")).toHaveAttribute("placeholder", "e.g. Engineering Lead");
  await expect(dialog.getByLabel("Company")).toHaveValue("Halcyon");
  await expect(dialog.getByLabel("Company")).toHaveAttribute("placeholder", "e.g. Halcyon");
  await expect(dialog.getByLabel("Initials")).toHaveValue("HS");
  await expect(dialog.getByLabel("Initials")).toHaveAttribute("placeholder", "TN");
  await expect(field(page, "initials")).toContainText(
    "Shown when there is no photo. Up to 3 characters.",
  );
  await expect(field(page, "show")).toContainText("Hidden testimonials stay here as drafts.");
  await context.close();
});

test("[TST-034] the new sheet: header and footer in the same frame, no Delete, Show on site on (strict)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials?edit=new");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
    await expectMatchesFigma(
      page.locator('[data-slot="testimonial-sheet-header"]'),
      sf.header,
      theme,
    );
    const footer = page.locator('[data-slot="testimonial-sheet-footer"]');
    await expectMatchesFigma(footer, sf.footer, theme);
    await expect(footer.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await expectMatchesFigma(footer.getByRole("button", { name: "Cancel" }), sf.cancel, theme);
    await expectMatchesFigma(
      footer.getByRole("button", { name: "Add testimonial" }),
      { ...sf.save, width: undefined },
      theme,
    );
  }
  await expect(sheet(page).getByRole("switch", { name: "Show on site" })).toBeChecked();
  await expect(sheet(page).getByLabel("Quote")).toHaveValue("");
  await expect(field(page, "quote").locator('[data-slot="textarea-counter"]')).toHaveText(
    "0 / 400",
  );
  await context.close();
});

test("[TST-035] the photo row in the 100:5222 look as a circle: initials avatar, No photo yet, Upload (strict)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  const photo = page.getByTestId("testimonial-photo-row");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(photo).toBeVisible();
    await expectMatchesFigma(photo, sf.photoRow, theme);
    await expect(photo).toHaveCSS("border-top-style", "dashed");
    await expectMatchesFigma(
      photo.locator('[data-slot="testimonial-photo-initials"] [data-slot="avatar"]'),
      sf.photoInitials,
      theme,
    );
  }
  await expect(photo).toContainText("No photo yet");
  await expect(photo).toContainText("JPG, PNG or WebP, at least 80 × 80 px. Cropped to a circle.");
  await expect(photo.locator('[data-slot="testimonial-photo-initials"]')).toHaveText("HS");
  await expect(photo.getByRole("button", { name: "Upload" })).toBeEnabled();
  await expect(photo.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await context.close();
});

test("[TST-032] with no testimonials the card is the first-run empty state (strict, the 101:4484 look)", async ({
  browser,
}) => {
  await resetTestimonials(db!, { rows: [] });
  const { context, page } = await openPage(browser, "/admin/testimonials");
  const empty = page.locator('[data-slot="testimonials-first-run"] [data-slot="empty-state"]');
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(empty, lf.firstRun, theme);
    await expectMatchesFigma(
      empty.locator('[data-slot="empty-state-icon"]'),
      emptyStateFigma.iconWrap,
      theme,
    );
  }
  await expect(empty).toContainText("No testimonials yet");
  await expect(empty).toContainText(
    "Add a quote from a teammate or client. It appears in the Testimonials section of your homepage.",
  );
  await empty.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
  await context.close();
});

test("[TST-032] a failed read shows the admin error boundary (with Retry) inside the shell; the page loads again once the read works", async ({
  browser,
}) => {
  // The order table is renamed on the test branch for this test only, so the uncached admin read throws (the public
  // read never touches it, so `/` keeps its testimonials). `restore` (also run by `finally`) renames it back.
  await resetTestimonials(db!);
  await db!.execute(sql`alter table testimonials_order rename to testimonials_order_e2e_off`);
  let restored = false;
  const restore = async () => {
    if (restored) return;
    restored = true;
    await db!.execute(sql`alter table testimonials_order_e2e_off rename to testimonials_order`);
  };
  try {
    const { context, page } = await openPage(browser, "/admin/testimonials");
    const boundary = page.getByText("Couldn't load this page");
    await expect(boundary).toBeVisible();
    await expect(
      page.getByText("Something went wrong while reading the latest data. Try again in a moment."),
    ).toBeVisible();
    // Inside the shell: the sidebar is still there, the list is not.
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page.locator('[data-slot="testimonials-list-card"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await restore();
    await page.getByRole("button", { name: "Retry" }).click();
    // reset() re-renders the segment; a refresh makes the server read again.
    await expect(async () => {
      if (await boundary.isVisible()) await page.reload();
      await expect(page.locator('[data-slot="testimonials-list-card"]')).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 20_000 });
    await context.close();
  } finally {
    await restore();
  }
});

test("[TST-025] the Sections page lists the Testimonials row with its switch and Edit link", async ({
  browser,
}) => {
  await resetLayout(db!);
  const { context, page } = await openPage(browser, "/admin/sections");
  const row = page
    .locator('[data-slot="section-row"][data-section="testimonials"]')
    .filter({ visible: true });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Testimonials");
  await expect(row.getByRole("switch")).toBeChecked();
  await expect(row.getByRole("link", { name: /Edit/ })).toHaveAttribute(
    "href",
    "/admin/testimonials",
  );
  // The default layout puts it right after Projects (OD-229).
  const order = await page
    .locator('[data-slot="section-row"]')
    .filter({ visible: true })
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-section")));
  expect(order.indexOf("testimonials")).toBe(order.indexOf("projects") + 1);
  await context.close();
});

test("[TST-076] the Sections row reads '3 quotes' (Figma 91:1592, strict Light/Dark/violet, visual Light) with the live-order block 121:7069", async ({
  browser,
}) => {
  // As drawn, Testimonials is the last row of the card (no bottom stroke): the layout puts it last.
  await resetLayout(db!, [
    ...HOMEPAGE_LAYOUT_DEFAULTS.filter((s) => s.type !== "testimonials"),
    { type: "testimonials", visible: true },
  ]);
  try {
    const { context, page } = await openPage(browser, "/admin/sections");
    const row = page
      .locator('[data-slot="section-row"][data-section="testimonials"]')
      .filter({ visible: true });
    await expect(row).toContainText("Testimonials");
    await expect(row).toContainText("3 quotes");
    const block = page.locator('[data-slot="preview-row"][data-section="testimonials"]');
    for (const theme of themes) {
      await applyTheme(page, theme);
      await expect(row).toBeVisible();
      await expectMatchesFigma(
        row.locator('[data-slot="section-row-body"]'),
        { ...sectionsFigma.row, border: undefined, height: 62 },
        theme,
      );
      await expectMatchesFigma(row, { width: 718, height: 62, radius: 0 }, theme);
      await expect(row).toHaveCSS("border-bottom-width", "0px");
      await expectMatchesFigma(block, sectionsFigma.previewBlock, theme);
    }
    await expect(block).toContainText("Testimonials");
    await applyTheme(page, light);
    await expect(row).toBeVisible();
    await expectScreenshotMatchesFigma(row, "sections-row-testimonials", { iconBudget: 12 });
    await context.close();
  } finally {
    await resetLayout(db!);
  }
});

test("[TST-052] the sidebar item in the 89:893 item look with the quote-down icon and count 3 reaches the page (strict)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/sections");
  const nav = page
    .locator('[data-slot="admin-nav-item"]')
    .filter({ hasText: "Testimonials", visible: true });
  await expect(nav).toHaveAttribute("href", "/admin/testimonials");
  await expect(nav.locator('[data-slot="nav-count"]').last()).toHaveText(/^,?\s*3$/);
  // CONTENT ends with Testimonials (after Blog).
  const content = page
    .locator('[data-slot="admin-nav-item"]')
    .filter({ visible: true })
    .filter({ has: page.locator('[data-slot="nav-label"]') });
  const labels = await content.locator('[data-slot="nav-label"]').allTextContents();
  expect(labels.indexOf("Testimonials")).toBe(labels.indexOf("Blog") + 1);
  const icon = nav.locator("svg").first();
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await expectMatchesFigma(nav, { ...adminNavItemFigma.default, width: 231 }, theme);
    await expectMatchesFigma(
      icon,
      { width: 18, height: 18, color: "muted-foreground", radius: 0 },
      theme,
    );
  }
  // The glyph is Hugeicons quote-down (stroke-rounded, OD-231): the same paths as the library's data.
  const drawn = (QuoteDownIcon as unknown as [string, { d: string }][]).map(([, a]) => a.d);
  expect(
    await icon.locator("path").evaluateAll((ps) => ps.map((p) => p.getAttribute("d"))),
  ).toEqual(drawn);
  await applyTheme(page, light);
  await nav.click();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  await ready(page);
  await expect(
    page.locator('[data-slot="admin-nav-item"]').filter({ hasText: "Testimonials", visible: true }),
  ).toHaveAttribute("aria-current", "page");
  await context.close();
});

test("[TST-036] Add testimonial creates it first in the list as Published with the toast", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await page.getByRole("button", { name: "Add testimonial" }).click();
  const dialog = page.getByRole("dialog", { name: "Add testimonial" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\?edit=new$/);
  await dialog.getByLabel("Quote").fill("A calm   reviewer.\nShips on time.");
  await dialog.getByLabel("Name", { exact: true }).fill("Rafi Karim");
  await dialog.getByLabel("Role").fill("Staff Engineer");
  await dialog.getByLabel("Company").fill("Northwind");
  await dialog.getByRole("button", { name: "Add testimonial" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Testimonial saved")).toBeVisible();
  await expect(rows(page)).toHaveCount(4);
  const first = rows(page).first();
  await expect(first.locator('[data-slot="testimonial-row-name"]')).toHaveText("Rafi Karim");
  await expect(first.locator('[data-slot="testimonial-row-role"]')).toHaveText(
    "Staff Engineer · Northwind",
  );
  await expect(first.locator('[data-slot="testimonial-row-quote"]')).toHaveText(
    "A calm reviewer. Ships on time.",
  );
  await expect(first.locator('[data-slot="testimonial-row-avatar"]')).toHaveText("RK");
  await expect(first).toContainText("Published");
  await expect(page).not.toHaveURL(/edit=/);
  await page.reload();
  await expect(rows(page).first()).toContainText("Rafi Karim");
  await expect(
    page
      .locator('[data-slot="admin-nav-item"]')
      .filter({ hasText: "Testimonials", visible: true })
      .locator('[data-slot="nav-count"]')
      .last(),
  ).toHaveText(/^,?\s*4$/);
  await context.close();
});

test("[TST-036] Save changes updates the row in place and focus returns to its Edit button", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await editButtons(page, "Client name").click();
  const dialog = page.getByRole("dialog", { name: "Edit testimonial" });
  await dialog.getByLabel("Name", { exact: true }).fill("Pablo Ortiz");
  await dialog.getByLabel("Company").fill("");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Testimonial saved")).toBeVisible();
  const row = rows(page).nth(2);
  await expect(row.locator('[data-slot="testimonial-row-name"]')).toHaveText("Pablo Ortiz");
  await expect(row.locator('[data-slot="testimonial-row-role"]')).toHaveText("Product Owner");
  await expect(editButtons(page, "Pablo Ortiz")).toBeFocused();
  await page.reload();
  await expect(rows(page).nth(2)).toContainText("Pablo Ortiz");
  await context.close();
});

test("[TST-036] an empty name focuses the field with aria-invalid and its error", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add testimonial" });
  await dialog.getByLabel("Quote").fill("Lovely to work with.");
  await dialog.getByRole("button", { name: "Add testimonial" }).click();
  const name = dialog.getByLabel("Name", { exact: true });
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Enter the name");
  await context.close();
});

test("[TST-031] reorder by keyboard and by pointer, refused ends, the live region, aria-disabled with one", async ({
  browser,
}) => {
  await resetTestimonials(db!, { rows: [ADMIN_TESTIMONIALS[0]!] });
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const handles = page.locator('[data-slot="testimonial-row-handle"]');
  await expect(handles.first()).toHaveAttribute("aria-disabled", "true");
  await expect(handles.first()).toHaveAccessibleName("Reorder Teammate name");
  await resetTestimonials(db!);
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  await expect(handles.first()).not.toHaveAttribute("aria-disabled", "true");
  await expect(handles.first()).toHaveAccessibleDescription("Can move down only");
  await expect(handles.nth(2)).toHaveAccessibleDescription("Can move up only");
  // Right after the reload the keys can arrive before hydration and do nothing: retry the pick-up (Escape drops a
  // half-done one first).
  let attempt = 0;
  await expect(async () => {
    if (attempt++ > 0) await page.keyboard.press("Escape");
    await handles.first().focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(liveRegion(page)).toHaveText("Teammate name is already first, position 1 of 3.", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press("ArrowDown");
  await expect(liveRegion(page)).toHaveText("Teammate name, position 2 of 3");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/testimonials/order"));
  await page.keyboard.press("Space");
  expect((await saved).status()).toBe(200);
  await expect(page.locator('[data-slot="testimonial-row-avatar"]').nth(1)).toHaveText("HS");
  // Pointer drag: Client name to the top.
  const from = (await handles.nth(2).boundingBox())!;
  const to = (await rows(page).first().boundingBox())!;
  const dropped = page.waitForResponse((r) => r.url().endsWith("/api/admin/testimonials/order"));
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 30, to.y + 10, { steps: 8 });
  await page.mouse.up();
  expect((await dropped).status()).toBe(200);
  await expect(rows(page).first()).toContainText("Client name");
  await page.reload();
  // Display order after both moves: PO, PD, HS (the tints follow the display index).
  const names = page.locator('[data-slot="testimonial-row-avatar"]');
  await expect(names.nth(0)).toHaveText("PO");
  await expect(names.nth(1)).toHaveText("PD");
  await expect(names.nth(2)).toHaveText("HS");
  await context.close();
});

test("[TST-031] a failed order save reverts the list and drops the queued save", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const orderCalls: string[] = [];
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/admin/testimonials/order", async (route) => {
    orderCalls.push(route.request().postData() ?? "");
    if (orderCalls.length === 1) {
      await held;
      await route.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } });
      return;
    }
    await route.continue();
  });
  const handle = page.getByRole("button", { name: "Reorder Client name" });
  await handle.focus();
  for (const key of ["Space", "ArrowUp", "Space", "Space", "ArrowUp", "Space"])
    await page.keyboard.press(key);
  await expect(rows(page).first()).toContainText("Client name");
  release();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect(rows(page).nth(2)).toContainText("Client name");
  await page.waitForTimeout(500);
  expect(orderCalls).toHaveLength(1);
  await page.unroute("**/api/admin/testimonials/order");
  await page.reload();
  await expect(rows(page).nth(2)).toContainText("Client name");
  await context.close();
});

test("[TST-031] a reorder after another tab changed the order answers 409: reverted, the toast, the list reloaded", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  // The other tab moves Client name to the top.
  const other = await context.request.put(`${prodOrigin}/api/admin/testimonials/order`, {
    headers: { origin: prodOrigin },
    data: { ids: [ids[2], ids[0], ids[1]], version: 0 },
  });
  expect(other.status()).toBe(200);
  const handle = page.locator('[data-slot="testimonial-row-handle"]').nth(1);
  await handle.focus();
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/admin/testimonials/order"));
  for (const key of ["Space", "ArrowUp", "Space"]) await page.keyboard.press(key);
  expect((await answered).status()).toBe(409);
  await expect(
    page.getByText("The list order changed in another tab. Reload to see the latest."),
  ).toBeVisible();
  await expect(page.locator('[data-slot="testimonial-row-avatar"]').first()).toHaveText("PO");
  // The reloaded order version saves the next move.
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/testimonials/order"));
  await page.getByRole("button", { name: "Reorder Client name" }).focus();
  for (const key of ["Space", "ArrowDown", "Space"]) await page.keyboard.press(key);
  expect((await saved).status()).toBe(200);
  await context.close();
});

/** Saves the first testimonial through the API from a "second tab", so the open sheet's version is stale. */
async function saveFromSecondTab(context: BrowserContext, authorName: string) {
  const { quote, authorRole, company, initials, avatarKey, visible } = ADMIN_TESTIMONIALS[0]!;
  const fields = { quote, authorRole, company, initials, avatarKey, visible };
  const res = await context.request.put(`${prodOrigin}/api/admin/testimonials/${ids[0]}`, {
    headers: { origin: prodOrigin },
    data: { version: 1, testimonial: { ...fields, authorName } },
  });
  expect(res.status()).toBe(200);
}

test("[TST-036] a save from a stale second tab answers 409: the inline alert's Reload, keyboard only", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openFirst(page);
  await saveFromSecondTab(context, "Changed in another tab");
  const dialog = page.getByRole("dialog", { name: "Edit testimonial" });
  await dialog.getByLabel("Company").fill("Halcyon Labs");
  await dialog.getByRole("button", { name: "Save changes" }).focus();
  await page.keyboard.press("Enter");
  const alert = dialog.getByRole("alert");
  await expect(alert).toHaveText(
    /This testimonial changed in another tab\. Reload to see the latest\./,
  );
  const reload = alert.getByRole("button", { name: "Reload" });
  await expect(reload).toBeFocused();
  await expect(rows(page).first()).toContainText("Changed in another tab");
  await page.keyboard.press("Enter");
  await expect(leaveDialog(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(leaveDialog(page).getByRole("button", { name: "Discard changes" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Changed in another tab");
  await expect(dialog.getByLabel("Company")).toHaveValue("Halcyon");
  await expect(alert).toHaveCount(0);
  await dialog.getByLabel("Company").fill("Halcyon Labs");
  await dialog.getByRole("button", { name: "Save changes" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(rows(page).first()).toContainText("Halcyon Labs");
  await context.close();
});

test("[TST-037] a delete from a stale second tab answers 409: the inline alert keeps focus, no silent overwrite", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openFirst(page);
  await saveFromSecondTab(context, "Renamed in another tab");
  const dialog = page.getByRole("dialog", { name: "Edit testimonial" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this testimonial?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("This testimonial changed in another tab.");
  await expect(confirm).toBeHidden();
  await page.waitForTimeout(100);
  await expect(alert.getByRole("button", { name: "Reload" })).toBeFocused();
  await expect(rows(page).first()).toContainText("Renamed in another tab");
  const put = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.url().endsWith(`/api/admin/testimonials/${ids[0]}`),
  );
  await dialog.getByRole("button", { name: "Save changes" }).click();
  expect((await put).status()).toBe(409);
  await alert.getByRole("button", { name: "Reload" }).click();
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Renamed in another tab");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Testimonial deleted")).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  await context.close();
});

test("[TST-037] the delete dialog (strict, Dialog 87:873 look): Cancel refocuses the clicked Delete; Delete removes the row", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[2]}`);
  const del = sheet(page).getByRole("button", { name: "Delete" });
  const confirm = page.getByRole("dialog", { name: "Delete this testimonial?" });
  for (const theme of themes.slice(0, 2)) {
    // A theme change reloads the page (the sheet reopens from ?edit=): open the confirm after it.
    await applyTheme(page, theme);
    await del.click();
    await expect(confirm).toContainText(
      "The quote from Client name is removed from the site and the admin. This can't be undone.",
    );
    await confirm.focus();
    const { width, padding, gap, radius, border, background, shadow } = dialogFigma.content;
    await expectMatchesFigma(
      confirm,
      { width, padding, gap, radius, border, background, shadow },
      theme,
    );
    await expectMatchesFigma(confirm.locator('[data-slot="dialog-icon"]'), dialogFigma.icon, theme);
    await expectMatchesFigma(
      confirm.getByRole("button", { name: "Cancel" }),
      dialogFigma.cancel,
      theme,
    );
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(del).toBeFocused();
  }
  await del.click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Testimonial deleted")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(rows(page)).toHaveCount(2);
  // The delete answered the new order version: the next reorder saves.
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/testimonials/order"));
  await page.locator('[data-slot="testimonial-row-handle"]').nth(1).focus();
  for (const key of ["Space", "ArrowUp", "Space"]) await page.keyboard.press(key);
  expect((await saved).status()).toBe(200);
  await context.close();
});

test("[TST-033] ?edit=<id> reopens the sheet after a reload and Back closes it", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openFirst(page);
  await expect(page).toHaveURL(new RegExp(`\\?edit=${ids[0]}$`));
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Edit testimonial" })).toBeVisible();
  await expect(sheet(page).getByLabel("Initials")).toHaveValue("HS");
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  await context.close();
});

test("[TST-033] an unknown id toasts 'This testimonial no longer exists' and closes", async ({
  browser,
}) => {
  const { context, page } = await openPage(
    browser,
    "/admin/testimonials?edit=00000000-0000-4000-8000-00000000ffff",
  );
  await expect(page.getByText("This testimonial no longer exists")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  await context.close();
});

test("[TST-038] closing a dirty sheet by ×, Esc, the scrim or Back asks the leave dialog", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  await openFirst(page);
  await sheet(page).getByLabel("Company").fill("Halcyon Labs");
  await sheet(page).getByLabel("Initials").fill("");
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
      "You changed 2 fields on this testimonial. If you leave now, those changes are lost.",
    );
    await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByLabel("Company")).toHaveValue("Halcyon Labs");
    await expect(page).toHaveURL(new RegExp(`\\?edit=${ids[0]}$`));
  }
  await page.goBack();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  // A clean sheet closes at once.
  await openFirst(page);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(leaveDialog(page)).toHaveCount(0);
  await context.close();
});

test("[TST-038] navigating away from a dirty sheet asks first: the in-sheet settings link and a page unload", async ({
  browser,
}) => {
  await resetTestimonials(db!, { storage: "none" });
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await sheet(page).getByLabel("Company").fill("Halcyon Labs");
  // A full page unload (reload, close, typed URL) is the browser's own leave prompt (ADM-038).
  let prompted = "";
  page.once("dialog", (d) => {
    prompted = d.type();
    void d.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => prompted).toBe("beforeunload");
  const tab = await context.newPage();
  await tab.goto(`${prodOrigin}/admin/testimonials?edit=${ids[0]}`);
  await sheet(tab).getByLabel("Company").fill("Halcyon Labs");
  const link = sheet(tab).getByRole("link", { name: "Configure Storage" });
  await link.click();
  await expect(leaveDialog(tab)).toBeVisible();
  await expect(leaveDialog(tab)).toContainText("You changed 1 field on this testimonial.");
  await leaveDialog(tab).getByRole("button", { name: "Keep editing" }).click();
  await expect(tab).toHaveURL(/\/admin\/testimonials\?edit=/);
  await expect(sheet(tab).getByLabel("Company")).toHaveValue("Halcyon Labs");
  await link.click();
  await leaveDialog(tab).getByRole("button", { name: "Discard changes" }).click();
  await expect(tab).toHaveURL(/\/admin\/settings#storage$/);
  await context.close();
});

test("[TST-033] Back on a clean open sheet closes it and returns focus to the Edit button that opened it", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  await ready(page);
  const edit = editButtons(page, "Client name");
  await edit.click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`\\?edit=${ids[2]}$`));
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/testimonials$/);
  await expect(edit).toBeFocused();
  await context.close();
});

test("[TST-012] storage not configured disables the photo row with the settings link; the rest still saves", async ({
  browser,
}) => {
  await resetTestimonials(db!, { storage: "none" });
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  const photo = page.getByTestId("testimonial-photo-row");
  await expect(photo.getByRole("button", { name: "Upload" })).toBeDisabled();
  const link = sheet(page).getByRole("link", { name: "Configure Storage" });
  await expect(link).toHaveAttribute("href", "/admin/settings#storage");
  await expect(sheet(page).locator('[data-slot="testimonial-storage-alert"]')).toContainText(
    "Storage isn't configured yet.",
  );
  await sheet(page).getByLabel("Company").fill("Halcyon Labs");
  await sheet(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(rows(page).first()).toContainText("Halcyon Labs");
  await context.close();
});

/** Answers the browser's storage traffic (no R2 here); the server pipeline is covered by the db route tests. */
async function fakeStorage(
  page: Page,
  process: (body: { key: string; kind: string }) => { status: number; json: unknown },
) {
  const puts: Buffer[] = [];
  const processed: unknown[] = [];
  const base = "uploads/2026/e2e00000-0000-4000-8000-0000000000a1";
  const webp = await sharp({
    create: {
      width: 256,
      height: 256,
      channels: 4,
      background: { r: 34, g: 197, b: 94, alpha: 1 },
    },
  })
    .webp()
    .toBuffer();
  await page.route("**/api/admin/storage/presign", (route) =>
    route.fulfill({
      json: {
        key: `${base}.png`,
        url: `${prodOrigin}/e2e-put/photo`,
        headers: { "content-type": "image/png" },
      },
    }),
  );
  await page.route("**/e2e-put/**", async (route) => {
    puts.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    await route.fulfill({ status: 200, body: "" });
  });
  await page.route("**/api/admin/testimonials/media/process", async (route) => {
    const body = route.request().postDataJSON() as { key: string; kind: string };
    processed.push(body);
    await route.fulfill(process(body));
  });
  await page.route(`${MEDIA_BASE}/**`, (route) =>
    route.fulfill({ body: webp, contentType: "image/webp" }),
  );
  return { base, puts, processed };
}

test("[TST-010] a generated 200 px PNG uploads as an avatar and shows in the sheet and, saved, in the list", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  const storage = await fakeStorage(page, ({ key }) => {
    const stem = key.replace(/\.png$/, "");
    return {
      status: 200,
      json: {
        key: `${stem}-w256.webp`,
        variants: [
          { key: `${stem}-w128.webp`, width: 128, height: 128 },
          { key: `${stem}-w256.webp`, width: 256, height: 256 },
        ],
        width: 200,
        height: 200,
      },
    };
  });
  await page.getByLabel("Upload photo").setInputFiles({
    name: "photo-200.png",
    mimeType: "image/png",
    buffer: await generatedPhoto(200),
  });
  const photo = page.getByTestId("testimonial-photo-row");
  await expect(photo).toContainText("photo-200.png");
  await expect(photo.locator('[data-slot="logo-tile"] img')).toHaveAttribute("src", /-w256\.webp$/);
  await expect(photo.locator('[data-slot="logo-tile"]')).toHaveCSS(
    "border-radius",
    /9999|50%|24px/,
  );
  expect(storage.puts).toHaveLength(1);
  const meta = await sharp(storage.puts[0]!).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["png", 200, 200]);
  expect(storage.processed).toEqual([{ key: `${storage.base}.png`, kind: "avatar" }]);
  await sheet(page).getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page)).toBeHidden();
  const tile = rows(page).first().locator('[data-slot="logo-tile"] img');
  await expect(tile).toHaveAttribute("src", new RegExp(`${storage.base}-w128\\.webp$`));
  await page.reload();
  await expect(rows(page).first().locator('[data-slot="logo-tile"] img')).toHaveAttribute(
    "src",
    /-w128\.webp$/,
  );
  await context.close();
});

test("[TST-010] a 79 px image shows the inline error and the photo is not set", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  // The process route's own answer for a 79 px image (asserted on the real route in testimonials-routes.db.test.ts).
  const storage = await fakeStorage(page, () => ({
    status: 400,
    json: {
      error: {
        code: "invalid_media",
        message: "Photo must be at least 80 × 80 px.",
        reason: "too_small",
      },
    },
  }));
  await page.getByLabel("Upload photo").setInputFiles({
    name: "photo-79.png",
    mimeType: "image/png",
    buffer: await generatedPhoto(79),
  });
  const photo = page.getByTestId("testimonial-photo-row");
  await expect(photo.getByRole("alert")).toHaveText("Photo must be at least 80 × 80 px.");
  await expect(photo).toContainText("No photo yet");
  expect((await sharp(storage.puts[0]!).metadata()).width).toBe(79);
  await context.close();
});

test("[TST-034] the quote counter follows the text and past 400 the field is invalid", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add testimonial" });
  const quote = dialog.getByLabel("Quote");
  const counter = field(page, "quote").locator('[data-slot="textarea-counter"]');
  await quote.fill("দারুণ কাজ");
  await expect(counter).toHaveText(`${[..."দারুণ কাজ"].length} / 400`);
  await quote.fill("a".repeat(400));
  await expect(counter).toHaveText("400 / 400");
  await expect(field(page, "quote").locator('[data-slot="testimonial-quote-live"]')).toHaveText(
    "Quote: 400 of 400 characters, the limit.",
  );
  await quote.fill("a".repeat(401));
  await expect(counter).toHaveText("401 / 400");
  await dialog.getByLabel("Name", { exact: true }).fill("Rafi Karim");
  await dialog.getByRole("button", { name: "Add testimonial" }).click();
  await expect(quote).toBeFocused();
  await expect(quote).toHaveAttribute("aria-invalid", "true");
  await expect(field(page, "quote")).toContainText("Keep the quote under 400 characters");
  await context.close();
});

test("[TST-036] offline: the banner shows in the sheet and Save and Delete are disabled", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  const save = sheet(page).getByRole("button", { name: "Save changes" });
  await expect(save).toBeEnabled();
  await context.setOffline(true);
  await expect(sheet(page).locator('[data-slot="offline-banner"]')).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(sheet(page).getByRole("button", { name: "Delete" })).toBeDisabled();
  await context.setOffline(false);
  await expect(save).toBeEnabled();
  await context.close();
});

test("[TST-036] a save after the session ended (401) goes to sign-in with the page as next", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, `/admin/testimonials?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  await context.clearCookies();
  await sheet(page).getByLabel("Company").fill("Halcyon Labs");
  await sheet(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=[^&]*testimonials[^&]*&reason=expired/);
  await context.close();
});

async function expectNoAxe(page: Page, include?: string) {
  const builder = new AxeBuilder({ page });
  if (include) builder.include(include);
  expect((await builder.analyze()).violations).toEqual([]);
}

test("[TST-085] axe: the list, the sheet (new and edit), the delete and leave dialogs, Light and Dark", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/testimonials");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/testimonials`);
    await ready(page);
    await expectNoAxe(page);
    await page.getByRole("button", { name: "Add testimonial" }).click();
    await expect(page.getByRole("dialog", { name: "Add testimonial" })).toBeVisible();
    await expectNoAxe(page, '[data-slot="testimonial-sheet"]');
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await openFirst(page);
    const dialog: Locator = page.getByRole("dialog", { name: "Edit testimonial" });
    await expect(dialog).toHaveAccessibleDescription("Changes publish when you click Save.");
    await expectNoAxe(page, '[data-slot="testimonial-sheet"]');
    await sheet(page).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("dialog", { name: "Delete this testimonial?" })).toBeVisible();
    await expectNoAxe(page, '[data-slot="dialog-content"]');
    await page
      .getByRole("dialog", { name: "Delete this testimonial?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await sheet(page).getByLabel("Company").fill("Halcyon Labs");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await expectNoAxe(page, '[data-slot="dialog-content"]');
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toBeHidden();
  }
  // Names and descriptions (TST-085).
  await expect(
    page.getByRole("button", { name: "Edit testimonial from Client name" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Reorder Client name" })).toBeVisible();
  await context.close();
});
