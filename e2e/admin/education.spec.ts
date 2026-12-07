import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import {
  educationListFigma as lf,
  educationSheetFigma as sf,
} from "../../src/features/education/components/admin/education-admin.figma";
import { sectionsFigma } from "../../src/features/sections/components/sections.figma";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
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

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;
const ids: string[] = [];

const DESKTOP = ["desktop-1440", "desktop-1920"];
const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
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

type Row = Omit<typeof education.$inferInsert, "id" | "position" | "version">;

/** The drawn sample entry of `97:3153` / `97:3186`. */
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

async function resetEducation(
  target: Db,
  options: { storage?: "none" | "configured"; rows?: Row[] } = {},
) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(education);
  await target.delete(educationOrder);
  ids.length = 0;
  for (const [position, row] of (options.rows ?? [SAMPLE]).entries()) {
    const [inserted] = await target
      .insert(education)
      .values({ ...row, position })
      .returning({ id: education.id });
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
    // Delete through the API so the cached public reads (tag `education`, nav count, section summary) are
    // revalidated.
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
    await setStorage(db, "none").catch(() => {});
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(!DESKTOP.includes(testInfo.project.name), "runs on the desktop projects");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetEducation(db!);
});

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Education", level: 1 })).toBeVisible();
}

/** Card corners (radius 14): Figma clips the Shadow/sm corner rows differently (as Projects, measured 22 to 27). */
const CARD_CORNERS = 28;

const rows = (page: Page) => page.locator('[data-slot="education-row"]');
const sheet = (page: Page) => page.locator('[data-slot="education-sheet"]');
const sheetField = (page: Page, slot: string) =>
  sheet(page).locator(`[data-slot="education-field-${slot}"]`);
const liveRegion = (page: Page) => page.locator('[data-slot="education-live-region"]');
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });

async function openSample(page: Page) {
  await page.getByRole("button", { name: "Edit BSc in Computer Science and Engineering" }).click();
  await expect(sheet(page)).toBeVisible();
}

test("[EDU-030] the list matches Figma 97:2996 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await expect(rows(page)).toHaveCount(1);
  const row = rows(page).first();
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    const header = page.locator('[data-slot="education-list-header"]');
    await expectMatchesFigma(header, lf.header, theme);
    await expectMatchesFigma(header.locator("h1"), lf.title, theme);
    await expectMatchesFigma(header.locator("p"), lf.description, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="education-list-actions"]'),
      lf.actions,
      theme,
    );
    await expectMatchesFigma(header.getByRole("button", { name: "Add education" }), lf.add, theme);
    await expectMatchesFigma(page.locator('[data-slot="education-list-card"]'), lf.card, theme);
    await expectMatchesFigma(row, lf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="education-row-handle"]'), lf.handle, theme);
    await expectMatchesFigma(row.locator('[data-slot="education-row-icon"]'), lf.iconTile, theme);
    await expectMatchesFigma(row.locator('[data-slot="education-row-text"]'), lf.text, theme);
    await expectMatchesFigma(row.locator('[data-slot="education-row-degree"]'), lf.degree, theme);
    await expectMatchesFigma(
      row.locator('[data-slot="education-row-institution"]'),
      lf.institution,
      theme,
    );
    await expectMatchesFigma(row.locator('[data-slot="education-row-years"]'), lf.years, theme);
    await expectMatchesFigma(row.locator('[data-slot="status-badge"]'), lf.badge, theme);
    await expectMatchesFigma(row.locator('[data-slot="education-row-edit"]'), lf.edit, theme);
    await expectMatchesFigma(page.locator('[data-slot="education-list-tip"]'), lf.tip, theme);
  }
  await expect(row).toContainText("BSc in Computer Science and Engineering");
  await expect(row).toContainText("Westbrook Institute of Technology · Lisbon, Portugal");
  await expect(row.locator('[data-slot="education-row-years"]')).toHaveText("2019 – 2023");
  await expect(row).toContainText("Published");
  await applyTheme(page, light);
  await ready(page);
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-list-header"]'),
    "education-list-header",
    { iconBudget: 8 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-list-card"]'),
    "education-list-card",
    // drag-drop-vertical, mortarboard-01 and pencil-edit-02 (Figma snaps their 1.5px strokes differently: the
    // pencil alone differs by 43 pixels).
    { cornerCap: CARD_CORNERS, iconBudget: 24 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-list-tip"]'),
    "education-list-tip",
    // alert-circle at 16px: 23 differing pixels measured (same glyph, stroke anti-aliasing).
    { iconBudget: 16 },
  );
  await context.close();
});

test("[EDU-034] the sheet matches Figma 97:3186 with the sample entry (strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/education?edit=${ids[0]}`);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(sheet(page)).toBeVisible();
    await expectMatchesFigma(sheet(page), sf.sheet, theme);
    const box = (await sheet(page).boundingBox())!;
    expect(box.x).toBe(1440 - 480);
    const header = page.locator('[data-slot="education-sheet-header"]');
    await expectMatchesFigma(header, sf.header, theme);
    await expectMatchesFigma(page.locator('[data-slot="education-sheet-title"]'), sf.title, theme);
    await expectMatchesFigma(
      page.locator('[data-slot="education-sheet-description"]'),
      sf.description,
      theme,
    );
    await expectMatchesFigma(page.locator('[data-slot="education-sheet-close"]'), sf.close, theme);
    await expectMatchesFigma(page.locator('[data-slot="education-sheet-body"]'), sf.body, theme);
    await expectMatchesFigma(sheetField(page, "type"), sf.type, theme);
    await expectMatchesFigma(
      sheetField(page, "type").locator('[data-slot="segmented-control"]'),
      sf.segmented,
      theme,
    );
    for (const slot of ["degree", "institution", "location"]) {
      await expectMatchesFigma(
        sheetField(page, slot).locator('[data-slot="input-field"]'),
        sf.field,
        theme,
      );
      await expectMatchesFigma(
        sheetField(page, slot).locator("label").first(),
        sf.fieldLabel,
        theme,
      );
      await expectMatchesFigma(sheetField(page, slot).locator("input"), sf.box, theme);
    }
    await expectMatchesFigma(sheetField(page, "years"), sf.years, theme);
    for (const select of await sheetField(page, "years").locator("select").all())
      await expectMatchesFigma(select, sf.box, theme);
    for (const field of await sheetField(page, "years").locator('[data-slot="input-field"]').all())
      await expectMatchesFigma(field, sf.yearField, theme);
    await expectMatchesFigma(
      sheetField(page, "result").locator('[data-slot="input-field"]'),
      sf.result,
      theme,
    );
    await expectMatchesFigma(
      sheetField(page, "result").locator('[data-slot="input-helper"]'),
      sf.helper,
      theme,
    );
    await expectMatchesFigma(sheetField(page, "show"), sf.show, theme);
    await expectMatchesFigma(sheetField(page, "show").getByRole("switch"), sf.switch, theme);
    const footer = page.locator('[data-slot="education-sheet-footer"]');
    await expectMatchesFigma(footer, sf.footer, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Delete" }), sf.delete, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Cancel" }), sf.cancel, theme);
    await expectMatchesFigma(footer.getByRole("button", { name: "Save changes" }), sf.save, theme);
  }
  await expect(page.getByRole("dialog", { name: "Edit education" })).toHaveAccessibleDescription(
    "Changes publish when you click Save.",
  );
  await expect(sheetField(page, "years").getByLabel("Start year")).toHaveValue("2019");
  await expect(sheetField(page, "years").getByLabel("End year")).toHaveValue("2023");
  await applyTheme(page, light);
  await expect(sheet(page)).toBeVisible();
  // The focus ring of the first field (Radix moves focus in) is not drawn: move it to the sheet itself.
  await sheet(page).evaluate((el) => (el as HTMLElement).focus());
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-sheet-header"]'),
    "education-sheet-header",
    { iconBudget: 4 },
  );
  // The logo row (OD-159) is not drawn: it is taken out of the flow for the drawn body's pixel layer (its own look is
  // strict in the next test).
  await page.addStyleTag({
    content: '[data-slot="education-field-logo"] { display: none !important; }',
  });
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-sheet-body"]'),
    "education-sheet-body",
    // location-01 and the two arrow-down-01 chevrons.
    { iconBudget: 12 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-sheet-footer"]'),
    "education-sheet-footer",
    // delete-02 in `destructive`: the same glyph, 51 differing pixels measured on its anti-aliased strokes.
    { iconBudget: 44 },
  );
  await context.close();
});

test("[EDU-034] undrawn sheet parts: new-entry header and footer, logo row, type labels (strict, nearest look)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education?edit=new");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(page.getByRole("dialog", { name: "Add education" })).toBeVisible();
    await expectMatchesFigma(
      page.locator('[data-slot="education-sheet-header"]'),
      sf.header,
      theme,
    );
    const footer = page.locator('[data-slot="education-sheet-footer"]');
    await expectMatchesFigma(footer, sf.footer, theme);
    await expect(footer.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await expectMatchesFigma(footer.getByRole("button", { name: "Cancel" }), sf.cancel, theme);
    await expectMatchesFigma(
      footer.getByRole("button", { name: "Add education" }),
      { ...sf.save, width: undefined },
      theme,
    );
    await expectMatchesFigma(page.getByTestId("education-logo-row"), sf.logoRow, theme);
    await expect(page.getByTestId("education-logo-row")).toHaveCSS("border-top-style", "dashed");
  }
  await expect(page.getByTestId("education-logo-row")).toContainText("No logo yet");
  const type = page.getByRole("radiogroup", { name: "Type" });
  await type.getByRole("radio", { name: "Course" }).click();
  await expect(sheetField(page, "degree").locator("label")).toHaveText("Course");
  await type.getByRole("radio", { name: "Certificate" }).click();
  await expect(sheetField(page, "degree").locator("label")).toHaveText("Certificate");
  await expectMatchesFigma(sheetField(page, "degree").locator("label"), sf.fieldLabel, light);
  await context.close();
});

test("[EDU-032] with no entries the card is the first-run empty state (strict, the 101:4484 look)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetEducation(db!, { rows: [] });
  const { context, page } = await openPage(browser, "/admin/education");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      page.locator('[data-slot="education-first-run"] [data-slot="empty-state"]'),
      lf.firstRun,
      theme,
    );
  }
  await expect(
    page.locator('[data-slot="education-first-run"] [data-slot="empty-state"]'),
  ).toContainText("No education yet");
  await page
    .locator('[data-slot="education-first-run"] [data-slot="empty-state"]')
    .getByRole("button", { name: "Add education" })
    .click();
  await expect(page.getByRole("dialog", { name: "Add education" })).toBeVisible();
  await context.close();
});

test("[EDU-076] the Sections row reads '1 entry' and the sidebar counts 1 (Figma 91:1502, 89:958)", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/sections");
  // The fixture row is written straight to the database and the summary reads the cached visible list: saving the
  // unchanged order revalidates it (as the Tech stack Content row test), whatever an earlier spec left cached.
  const list = await (await context.request.get(`${prodOrigin}/api/admin/education`)).json();
  const saved = await context.request.put(`${prodOrigin}/api/admin/education/order`, {
    headers: { origin: prodOrigin },
    data: { ids: (list.items as { id: string }[]).map((i) => i.id), version: list.orderVersion },
  });
  expect(saved.ok(), `PUT /api/admin/education/order: ${saved.status()}`).toBe(true);
  await page.reload();
  const row = page
    .locator('[data-slot="section-row"][data-section="education"]')
    .filter({ visible: true });
  await expect(row).toContainText("1 entry");
  const nav = page
    .locator('[data-slot="admin-nav-item"]')
    .filter({ hasText: "Education", visible: true });
  await expect(nav.locator('[data-slot="nav-count"]').last()).toHaveText(/^,?\s*1$/);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(row).toBeVisible();
    // As the Sections spec: the 718x63 row with its bottom stroke, its body 62 high with the drawn padding and gap.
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
  await expectScreenshotMatchesFigma(row, "sections-row-education", { iconBudget: 12 });
  // mortarboard-01 at 18px: Figma's render of the glyph differs by 23 pixels (budget 8 + 16).
  await expectScreenshotMatchesFigma(nav, "sidebar-nav-education", { iconBudget: 16 });
  await context.close();
});

test("[EDU-036] Add education on the first click (no reload) creates the entry at the top as Published", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  // No reload before the first click: the sheet opens from the server-rendered list.
  await page.getByRole("button", { name: "Add education" }).click();
  const dialog = page.getByRole("dialog", { name: "Add education" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\?edit=new$/);
  await dialog.getByLabel("Degree").fill("MSc in Data Science");
  await dialog.getByLabel("Institution", { exact: true }).fill("Northfield University");
  await dialog.getByLabel("Location").fill("Porto, Portugal");
  await dialog.getByLabel("Start year").selectOption("2024");
  await dialog.getByLabel("End year").selectOption("2026");
  await dialog.getByRole("button", { name: "Add education" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Education saved")).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("MSc in Data Science");
  await expect(rows(page).first()).toContainText("Published");
  await expect(rows(page).first()).toContainText("2024 – 2026");
  await expect(page).not.toHaveURL(/edit=/);
  // Saved: a reload reads it back at the top, and the sidebar count follows.
  await page.reload();
  await expect(rows(page).first()).toContainText("MSc in Data Science");
  await expect(
    page
      .locator('[data-slot="admin-nav-item"]')
      .filter({ hasText: "Education", visible: true })
      .locator('[data-slot="nav-count"]')
      .last(),
  ).toHaveText(/^,?\s*2$/);
  await context.close();
});

test("[EDU-036] Bengali degree and institution save and show unclipped in the row", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await page.getByRole("button", { name: "Add education" }).click();
  const dialog = page.getByRole("dialog", { name: "Add education" });
  await dialog.getByLabel("Degree").fill("কম্পিউটার বিজ্ঞানে স্নাতক");
  await dialog.getByLabel("Institution", { exact: true }).fill("ঢাকা বিশ্ববিদ্যালয়");
  await dialog.getByLabel("Start year").selectOption("2018");
  await dialog.getByLabel("End year").selectOption("2022");
  await dialog.getByRole("button", { name: "Add education" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const row = rows(page).first();
  await expect(row.locator('[data-slot="education-row-degree"]')).toHaveText(
    "কম্পিউটার বিজ্ঞানে স্নাতক",
  );
  await expect(row.locator('[data-slot="education-row-institution"]')).toHaveText(
    "ঢাকা বিশ্ববিদ্যালয়",
  );
  for (const slot of ["education-row-degree", "education-row-institution"]) {
    const clipped = await row
      .locator(`[data-slot="${slot}"]`)
      .evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 1);
    expect(clipped).toBe(false);
  }
  await context.close();
});

test("[EDU-036] Save changes updates the row in place", async ({ browser }, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openSample(page);
  const dialog = page.getByRole("dialog", { name: "Edit education" });
  await dialog.getByLabel("Degree").fill("BSc in Software Engineering");
  await dialog.getByRole("switch", { name: "Show on site" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Education saved")).toBeVisible();
  const row = rows(page).first();
  await expect(row).toContainText("BSc in Software Engineering");
  await expect(row).toContainText("Draft");
  // Closing returns focus to the Edit button that opened the sheet (EDU-033).
  await expect(
    page.getByRole("button", { name: "Edit BSc in Software Engineering" }),
  ).toBeFocused();
  await page.reload();
  await expect(rows(page).first()).toContainText("BSc in Software Engineering");
  await context.close();
});

test("[EDU-036] a missing start year focuses the select with aria-invalid and its error", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add education" });
  await dialog.getByLabel("Degree").fill("MSc");
  await dialog.getByLabel("Institution", { exact: true }).fill("Northfield University");
  await dialog.getByRole("button", { name: "Add education" }).click();
  const start = dialog.getByLabel("Start year");
  await expect(start).toBeFocused();
  await expect(start).toHaveAttribute("aria-invalid", "true");
  await expect(start).toHaveAccessibleDescription("Choose a year");
  await context.close();
});

test("[EDU-031] reorder by keyboard and by pointer, aria-disabled with one entry, the live region, saved", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetEducation(db!, { rows: [SAMPLE] });
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  const onlyHandle = page.getByRole("button", {
    name: "Reorder BSc in Computer Science and Engineering",
  });
  await expect(onlyHandle).toHaveAttribute("aria-disabled", "true");
  await resetEducation(db!, { rows: [SAMPLE, COURSE, CERTIFICATE] });
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  const first = page.getByRole("button", {
    name: "Reorder BSc in Computer Science and Engineering",
  });
  await expect(first).not.toHaveAttribute("aria-disabled", "true");
  // At the top the move up is refused and said.
  await first.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(liveRegion(page)).toHaveText(
    "BSc in Computer Science and Engineering is already first, position 1 of 3.",
  );
  await page.keyboard.press("ArrowDown");
  await expect(liveRegion(page)).toHaveText(
    "BSc in Computer Science and Engineering, position 2 of 3",
  );
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/education/order"));
  await page.keyboard.press("Space");
  expect((await saved).status()).toBe(200);
  await expect(rows(page).nth(1)).toContainText("BSc in Computer Science and Engineering");
  // Pointer drag: the certificate to the top.
  const handle = page.getByRole("button", { name: "Reorder AWS Cloud Practitioner" });
  const from = (await handle.boundingBox())!;
  const to = (await rows(page).first().boundingBox())!;
  const dropped = page.waitForResponse((r) => r.url().endsWith("/api/admin/education/order"));
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 30, to.y + 10, { steps: 8 });
  await page.mouse.up();
  expect((await dropped).status()).toBe(200);
  await expect(rows(page).first()).toContainText("AWS Cloud Practitioner");
  await page.reload();
  await expect(rows(page).nth(0)).toContainText("AWS Cloud Practitioner");
  await expect(rows(page).nth(1)).toContainText("Advanced React Patterns");
  await expect(rows(page).nth(2)).toContainText("BSc in Computer Science and Engineering");
  await context.close();
});

test("[EDU-031] a failed order save reverts the list and drops the queued save", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetEducation(db!, { rows: [SAMPLE, COURSE, CERTIFICATE] });
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  const orderCalls: string[] = [];
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/admin/education/order", async (route) => {
    orderCalls.push(route.request().postData() ?? "");
    if (orderCalls.length === 1) {
      await held;
      await route.fulfill({
        status: 500,
        json: { error: { code: "internal", message: "boom" } },
      });
      return;
    }
    await route.continue();
  });
  const handle = page.getByRole("button", { name: "Reorder AWS Cloud Practitioner" });
  await handle.focus();
  for (const key of ["Space", "ArrowUp", "Space", "Space", "ArrowUp", "Space"])
    await page.keyboard.press(key);
  await expect(rows(page).first()).toContainText("AWS Cloud Practitioner");
  release();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect(rows(page).nth(2)).toContainText("AWS Cloud Practitioner");
  await page.waitForTimeout(500);
  expect(orderCalls).toHaveLength(1);
  await page.unroute("**/api/admin/education/order");
  await page.reload();
  await expect(rows(page).nth(2)).toContainText("AWS Cloud Practitioner");
  await context.close();
});

/** Saves the sample through the API from a "second tab", so the open sheet's version is stale. */
async function saveFromSecondTab(context: BrowserContext, degree: string) {
  const res = await context.request.put(`${prodOrigin}/api/admin/education/${ids[0]}`, {
    headers: { origin: prodOrigin },
    data: {
      version: 1,
      education: { ...SAMPLE, degree, logoVariants: undefined },
    },
  });
  expect(res.status()).toBe(200);
}

test("[EDU-036] a save from a stale second tab answers 409: recovered with the keyboard only through the inline alert", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openSample(page);
  await saveFromSecondTab(context, "Changed in another tab");
  const dialog = page.getByRole("dialog", { name: "Edit education" });
  await dialog.getByLabel("Location").fill("Braga, Portugal");
  await dialog.getByRole("button", { name: "Save changes" }).focus();
  await page.keyboard.press("Enter");
  const alert = dialog.getByRole("alert");
  await expect(alert).toHaveText(/This entry changed in another tab\. Reload to see the latest\./);
  const reload = alert.getByRole("button", { name: "Reload" });
  await expect(reload).toBeFocused();
  // The list row already shows the other tab's save.
  await expect(rows(page).first()).toContainText("Changed in another tab");
  await page.keyboard.press("Enter");
  // The unsaved edit is lost only after the leave confirm (Keep editing has focus; Tab, Enter discards).
  await expect(leaveDialog(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(leaveDialog(page).getByRole("button", { name: "Discard changes" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Degree")).toHaveValue("Changed in another tab");
  await expect(dialog.getByLabel("Location")).toHaveValue("Lisbon, Portugal");
  await expect(alert).toHaveCount(0);
  await dialog.getByLabel("Location").fill("Braga, Portugal");
  await dialog.getByRole("button", { name: "Save changes" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(rows(page).first()).toContainText("Changed in another tab");
  await expect(rows(page).first()).toContainText("Braga, Portugal");
  await context.close();
});

test("[EDU-037] a delete from a stale second tab answers 409: the inline alert, the list reloads, no silent overwrite", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openSample(page);
  await saveFromSecondTab(context, "Renamed in another tab");
  const dialog = page.getByRole("dialog", { name: "Edit education" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
  await confirm.getByRole("button", { name: "Delete" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("This entry changed in another tab.");
  // Once the confirm dialog has closed, Reload keeps the focus (Radix would hand it back to Delete).
  await expect(confirm).toBeHidden();
  await page.waitForTimeout(100);
  await expect(alert.getByRole("button", { name: "Reload" })).toBeFocused();
  await expect(rows(page).first()).toContainText("Renamed in another tab");
  // The stale form cannot overwrite the other tab: Save answers 409 again.
  const put = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.url().endsWith(`/api/admin/education/${ids[0]}`),
  );
  await dialog.getByRole("button", { name: "Save changes" }).click();
  expect((await put).status()).toBe(409);
  await expect(rows(page).first()).toContainText("Renamed in another tab");
  // After Reload the form holds the current entry and a Delete succeeds.
  await alert.getByRole("button", { name: "Reload" }).click();
  await expect(dialog.getByLabel("Degree")).toHaveValue("Renamed in another tab");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Entry deleted")).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await context.close();
});

test("[EDU-037] Delete asks in the destructive dialog, removes the row and the next reorder saves", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetEducation(db!, { rows: [SAMPLE, COURSE, CERTIFICATE] });
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await page.getByRole("button", { name: "Edit Advanced React Patterns" }).click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
  await expect(confirm).toContainText(
    "It is removed from the site and the admin. This can't be undone.",
  );
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Entry deleted")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(rows(page)).toHaveCount(2);
  // The delete answered the new order version: the next reorder does not answer 409.
  const handle = page.getByRole("button", { name: "Reorder AWS Cloud Practitioner" });
  await handle.focus();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/admin/education/order"));
  for (const key of ["Space", "ArrowUp", "Space"]) await page.keyboard.press(key);
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(rows(page).first()).toContainText("AWS Cloud Practitioner");
  await context.close();
});

test("[EDU-033] ?edit=<id> reopens the sheet after a reload and Back closes it", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openSample(page);
  await expect(page).toHaveURL(new RegExp(`\\?edit=${ids[0]}$`));
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Edit education" })).toBeVisible();
  await expect(sheet(page).getByLabel("Degree")).toHaveValue(
    "BSc in Computer Science and Engineering",
  );
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/education$/);
  await context.close();
});

test("[EDU-033] an unknown id toasts 'This entry no longer exists' and closes", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(
    browser,
    "/admin/education?edit=00000000-0000-4000-8000-00000000ffff",
  );
  await expect(page.getByText("This entry no longer exists")).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/education$/);
  await context.close();
});

test("[EDU-038] closing a dirty sheet by ×, Esc, the scrim or Back asks the leave dialog", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  await ready(page);
  await openSample(page);
  await sheet(page).getByLabel("Location").fill("Braga, Portugal");
  await sheet(page).getByLabel("Result (optional)").fill("");
  const closers: [string, () => Promise<void>][] = [
    ["×", () => sheet(page).getByRole("button", { name: "Close" }).click()],
    ["Esc", () => page.keyboard.press("Escape")],
    ["scrim", () => page.mouse.click(200, 450)],
    [
      "Back",
      async () => {
        await page.goBack();
      },
    ],
  ];
  for (const [, close] of closers) {
    await close();
    await expect(leaveDialog(page)).toBeVisible();
    await expect(leaveDialog(page)).toContainText(
      "You changed 2 fields on this entry. If you leave now, those changes are lost.",
    );
    await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByLabel("Location")).toHaveValue("Braga, Portugal");
    await expect(page).toHaveURL(new RegExp(`\\?edit=${ids[0]}$`));
  }
  await page.goBack();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/education$/);
  // Back on the dirty sheet added no history entry: one more Back leaves the list (to the blank start page).
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
  await page.goto(`${prodOrigin}/admin/education`);
  await ready(page);
  // A clean sheet closes at once.
  await openSample(page);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(leaveDialog(page)).toHaveCount(0);
  await context.close();
});

test("[EDU-012] storage not configured disables the logo row and links the storage settings", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  await resetEducation(db!, { storage: "none" });
  const { context, page } = await openPage(browser, `/admin/education?edit=${ids[0]}`);
  const row = page.getByTestId("education-logo-row");
  await expect(row.getByRole("button", { name: "Replace" })).toBeDisabled();
  const link = sheet(page).getByRole("link", { name: "Configure Storage" });
  await expect(link).toHaveAttribute("href", "/admin/settings#storage");
  await expect(sheet(page).locator('[data-slot="education-storage-alert"]')).toContainText(
    "Storage isn't configured yet.",
  );
  await context.close();
});

test("[EDU-010] an SVG logo is rasterised in the browser and only a PNG is uploaded", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/education?edit=${ids[0]}`);
  await expect(sheet(page)).toBeVisible();
  // Storage is fictional here (no R2): the browser's storage traffic is answered by the test; the server's raster
  // pipeline for the same PNG is covered by the route tests (education-routes.db.test.ts).
  const presignBodies: unknown[] = [];
  const putBodies: Buffer[] = [];
  const processBodies: unknown[] = [];
  const webp = await sharp({
    create: {
      width: 256,
      height: 256,
      channels: 4,
      background: { r: 29, g: 78, b: 216, alpha: 1 },
    },
  })
    .webp()
    .toBuffer();
  const base = "uploads/2026/e2e00000-0000-4000-8000-0000000000ed";
  await page.route("**/api/admin/storage/presign", async (route) => {
    presignBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        key: `${base}.png`,
        url: `${prodOrigin}/e2e-put/logo`,
        headers: { "content-type": "image/png" },
      },
    });
  });
  await page.route("**/e2e-put/**", async (route) => {
    putBodies.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    await route.fulfill({ status: 200, body: "" });
  });
  await page.route("**/api/admin/education/media/process", async (route) => {
    processBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        kind: "logo",
        key: `${base}-w256.webp`,
        variants: [
          { key: `${base}-w128.webp`, width: 128, height: 128 },
          { key: `${base}-w256.webp`, width: 256, height: 256 },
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
  await page.getByLabel("Upload institution logo").setInputFiles({
    name: "westbrook-logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(svg),
  });
  const logo = page.getByTestId("education-logo-row");
  await expect(logo).toContainText("westbrook-logo.svg");
  await expect(logo.getByRole("img", { name: "Institution logo" })).toHaveAttribute(
    "src",
    /-w256\.webp$/,
  );
  expect(presignBodies).toHaveLength(1);
  expect((presignBodies[0] as { contentType: string }).contentType).toBe("image/png");
  expect(putBodies).toHaveLength(1);
  expect([...putBodies[0]!.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(putBodies[0]!.toString("utf8")).not.toContain("<svg");
  expect((await sharp(putBodies[0]!).metadata()).format).toBe("png");
  expect(processBodies).toEqual([{ key: `${base}.png`, kind: "logo" }]);
  expect(await page.evaluate(() => (window as { __svgRan?: boolean }).__svgRan)).toBeUndefined();
  await context.close();
});

test("[EDU-036] offline: the banner shows in the sheet and Save is disabled", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, `/admin/education?edit=${ids[0]}`);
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

test("[EDU-085] axe: the list, the sheet (new and edit), the delete and leave dialogs, Light and Dark", async ({
  browser,
}, testInfo) => {
  only1440(testInfo);
  const { context, page } = await openPage(browser, "/admin/education");
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/education`);
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Add education" }).click();
    await expect(page.getByRole("dialog", { name: "Add education" })).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[data-slot="education-sheet"]').analyze())
        .violations,
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await openSample(page);
    expect(
      (await new AxeBuilder({ page }).include('[data-slot="education-sheet"]').analyze())
        .violations,
    ).toEqual([]);
    await sheet(page).getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete this entry?" });
    await expect(confirm).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[data-slot="dialog-content"]').analyze()).violations,
    ).toEqual([]);
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await sheet(page).getByLabel("Location").fill("Braga, Portugal");
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(leaveDialog(page)).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('[data-slot="dialog-content"]').analyze()).violations,
    ).toEqual([]);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(sheet(page)).toBeHidden();
  }
  await context.close();
});

test("[EDU-085] at 1920 the sheet stays a 480 panel on the right and the list has no horizontal overflow", async ({
  browser,
}, testInfo) => {
  only1920(testInfo);
  const { context, page } = await openPage(browser, "/admin/education", {
    width: 1920,
    height: 1080,
  });
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920);
  await expectMatchesFigma(rows(page).first(), { ...lf.row, width: undefined }, light);
  await openSample(page);
  const box = (await sheet(page).boundingBox())!;
  expect([box.x, box.width, box.height]).toEqual([1920 - 480, 480, 1080]);
  await expectMatchesFigma(page.locator('[data-slot="education-sheet-header"]'), sf.header, light);
  await expectMatchesFigma(page.locator('[data-slot="education-sheet-footer"]'), sf.footer, light);
  await sheet(page).evaluate((el) => (el as HTMLElement).focus());
  // The header and footer are the same 480 frames at every desktop width (baselines exported once, filed per project).
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-sheet-header"]'),
    "education-sheet-header",
    { iconBudget: 4 },
  );
  await expectScreenshotMatchesFigma(
    page.locator('[data-slot="education-sheet-footer"]'),
    "education-sheet-footer",
    // delete-02 in `destructive`: the same glyph, 51 differing pixels measured on its anti-aliased strokes.
    { iconBudget: 44 },
  );
  await context.close();
});
