import AxeBuilder from "@axe-core/playwright";
import { eq, sql } from "drizzle-orm";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import {
  pageEditorFigma as ef,
  pagesFooterFigma as ff,
  pagesListFigma as lf,
  seoPageRowFigma as sf,
  SEO_ROW_FILLS,
} from "../../src/features/pages/components/admin/pages-admin.figma";
import { adminNavItemFigma } from "../../src/shared/ui/admin/nav-item/admin-nav-item.figma";
import { sitePages } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { ADMIN_SEO_META } from "../fixtures/pages/admin";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, type PublicFixture } from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearPublicPages,
  contentFields,
  saveFooter,
  savePage,
  seedPublicPages,
} from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

/*
 * The Pages admin at 1440 (PGS-030..PGS-037, PGS-101, PGS-111) against the production server on the test branch.
 * Undrawn screens (OD-209) get the strict layer against the nearest drawn look (`pages-admin.figma.ts`); the SEO Pages
 * card rows `2089:16633` / `2089:16736` are drawn: strict (Light, Dark) and visual (Light).
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };
const themes = [light, dark, violet];
/** The footer's copyright year: the current UTC year at render (PGS-065). */
const YEAR = new Date().getUTCFullYear();
const only1440 = (info: TestInfo) =>
  test.skip(info.project.name !== "desktop-1440", "runs on desktop-1440");

test.beforeAll(async ({ playwright }, info) => {
  if (info.project.name !== "desktop-1440") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
    await dbLock.release();
  }
});

test.beforeEach(async ({}, info) => {
  only1440(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicPages(fx!);
  for (const key of ["about", "privacy"] as const) {
    await savePage(fx!.api, key, (p) => ({ ...contentFields(p), ...ADMIN_SEO_META[key] }));
  }
});

async function open(browser: Browser, path: string) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    storageState: await fx!.api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

const rows = (page: Page) => page.locator('[data-slot="pages-row"]');
const footerCard = (page: Page) => page.locator('[data-slot="pages-footer-card"]');
const editor = (page: Page) => page.locator('[data-slot="pages-editor"]');
const saveBar = (page: Page) => page.getByTestId("pages-save-bar");
const leaveDialog = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Leave without saving?" });

async function listReady(page: Page) {
  await expect(page.getByRole("heading", { name: "Pages", level: 1 })).toBeVisible();
}
async function editorReady(page: Page, name: string) {
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.locator('[data-slot="rich-text-document"]').first()).toBeVisible();
}

/** Bumps a page's version through the API (another tab's save). */
async function saveElsewhere(key: "about" | "privacy" | "terms") {
  await savePage(fx!.api, key, (p) => ({ ...contentFields(p), metaTitle: `${p.metaTitle ?? ""}` }));
}

// ----- Navigation -----

test("[PGS-030] the SITE group has Pages, active on its screens, with the breadcrumb", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  const nav = page.getByRole("navigation", { name: "Admin" });
  const item = nav.getByRole("link", { name: "Pages" });
  await expect(item).toHaveAttribute("href", "/admin/pages");
  await expect(item).toHaveAttribute("aria-current", "page");
  const siteLabels = await nav
    .getByRole("link")
    .evaluateAll((links) => links.map((l) => l.textContent?.trim()));
  expect(siteLabels.slice(-4)).toEqual(["Sections & layout", "Pages", "SEO", "Settings"]);
  // The drawn Active item (`89:900`) without its width: the shell's sidebar column is wider than the gallery frame.
  await expectMatchesFigma(item, { ...adminNavItemFigma.active, width: undefined }, light);
  const crumb = page.locator('[data-slot="admin-topbar-breadcrumb"]');
  await expect(crumb).toHaveText(/^Site\s*\/\s*Pages$/);
  await rows(page).filter({ hasText: "Privacy Policy" }).getByRole("link").first().click();
  await editorReady(page, "Privacy Policy");
  await expect(crumb).toHaveText(/^Site \/ Pages\s*\/\s*Privacy Policy$/);
  await expect(item).toHaveAttribute("aria-current", "page");
  await context.close();
});

// ----- List -----

test("[PGS-031] the list shows the four pages with status, path, date and edit link (strict Light, Dark, violet)", async ({
  browser,
}) => {
  await savePage(fx!.api, "terms", (p) => ({ ...contentFields(p), visible: false }));
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  await expect(rows(page)).toHaveCount(4);
  const expected = [
    ["About", "/about", "Published"],
    ["Privacy Policy", "/privacy", "Published"],
    ["Terms", "/terms", "Hidden"],
    ["Not found page", "Shown for broken links", null],
  ] as const;
  for (const [i, [name, path, status]] of expected.entries()) {
    const row = rows(page).nth(i);
    await expect(row.locator('[data-slot="pages-row-name"]')).toHaveText(name);
    await expect(row.locator('[data-slot="pages-row-path"]')).toHaveText(path);
    if (status) await expect(row.locator('[data-slot="status-badge"]')).toHaveText(status);
    await expect(row.getByRole("link", { name: `Edit ${name}` })).toHaveAttribute(
      "href",
      `/admin/pages/${["about", "privacy", "terms", "not_found"][i]}`,
    );
  }
  await expect(rows(page).nth(1).locator('[data-slot="pages-row-updated"]')).toHaveText(
    "Updated Nov 24, 2026",
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await listReady(page);
    const header = page.locator('[data-slot="pages-list-header"]');
    await expectMatchesFigma(header.locator("h1"), lf.title, theme);
    await expectMatchesFigma(header.locator("p"), lf.description, theme);
    await expectMatchesFigma(page.locator('[data-slot="pages-list-card"]'), lf.card, theme);
    const row = rows(page).nth(1);
    await expectMatchesFigma(row, lf.row, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-icon"]'), lf.iconTile, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-text"]'), lf.text, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-name"]'), lf.name, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-path"]'), lf.path, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-updated"]'), lf.updated, theme);
    await expectMatchesFigma(row.locator('[data-slot="status-badge"]'), lf.badge, theme);
    await expectMatchesFigma(row.locator('[data-slot="pages-row-edit"]'), lf.edit, theme);
  }
  // The whole row opens the editor.
  await applyTheme(page, light);
  await listReady(page);
  const terms = rows(page).nth(2);
  await expect(terms).toBeVisible();
  const box = (await terms.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await editorReady(page, "Terms");
  await context.close();
});

// ----- Footer card -----

test("[PGS-032] the Footer card saves, validates, shows the 409 alert, guards leaving and previews live", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  const card = footerCard(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await expect(card).toBeVisible();
    await expectMatchesFigma(card, ff.card, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="pages-footer-card-header"]'),
      ff.header,
      theme,
    );
    await expectMatchesFigma(card.locator("h2"), ff.title, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="pages-footer-card-header"] p'),
      ff.description,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="pages-footer-card-body"]'), ff.body, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="pages-footer-card-footer"]'),
      ff.footer,
      theme,
    );
  }
  await applyTheme(page, light);
  const save = card.getByRole("button", { name: "Save footer" });
  await expect(save).toBeDisabled();
  await expect(card.getByLabel("Wordmark")).toHaveAttribute("placeholder", "Alex\nRivera");
  const preview = card.getByTestId("pages-footer-preview-text");
  await expect(preview).toHaveText(
    `© ${YEAR} Alex Rivera. · License · Privacy Policy · Terms · Back to top`,
  );

  // Live preview and validation.
  await card.getByLabel("Copyright name").fill("Rivera Studio");
  await expect(preview).toContainText(`© ${YEAR} Rivera Studio.`);
  await card.getByLabel("License URL").fill("ftp://nope");
  await card.getByLabel("License URL").blur();
  await expect(
    card.getByText("Use a full URL starting with https:// or a path starting with /"),
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await card.getByLabel("License URL").fill("/license");

  // The leave guard.
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "SEO" }).click();
  await expect(leaveDialog(page)).toContainText("You changed 2 fields on this page.");
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/admin\/pages$/);

  // Save.
  await save.click();
  await expect(page.getByText("Footer saved")).toBeVisible();
  await expect(save).toBeDisabled();
  const got = await fx!.api.get(`${prodOrigin}/api/admin/pages`);
  expect((await got.json()).footer).toMatchObject({
    copyrightHolder: "Rivera Studio",
    licenseUrl: "/license",
  });

  // 409: another tab saved the footer meanwhile.
  await card.getByLabel("License link").fill("MIT");
  await saveFooter(fx!.api, {
    wordmark: null,
    copyrightHolder: "Other Tab",
    licenseLabel: null,
    licenseUrl: "/license",
  });
  await save.click();
  const conflict = card.locator('[data-slot="pages-footer-conflict"]');
  await expect(conflict).toHaveText(
    /The footer changed in another tab\. Reload to see the latest\./,
  );
  await expect(conflict.getByRole("button", { name: "Reload" })).toBeFocused();
  await conflict.getByRole("button", { name: "Reload" }).click();
  await expect(leaveDialog(page)).toContainText("You changed 1 field on this page.");
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(card.getByLabel("Copyright name")).toHaveValue("Other Tab");
  await expect(card.getByLabel("License link")).toHaveValue("");
  await context.close();
});

// ----- Editors -----

test("[PGS-033] each editor has its fields, the inline visible error, the last-updated line and the meters (strict Light, Dark, violet)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages/about");
  await editorReady(page, "About");
  const ed = editor(page);
  await expect(ed.getByLabel("Title", { exact: true })).toHaveValue("About");
  await expect(ed.getByLabel("Intro")).toHaveValue(/^Software engineer in Lisbon/);
  await expect(ed.getByRole("heading", { name: "On this page" })).toBeVisible();
  for (const name of ["Experience", "Education", "Tech stack"])
    await expect(ed.getByRole("switch", { name })).toBeChecked();
  await expect(ed.locator('[data-slot="pages-last-updated"]')).toHaveCount(0);
  await expect(ed.getByLabel("Meta title")).toHaveValue(ADMIN_SEO_META.about.metaTitle);
  await expect(ed.getByText("41 / 60")).toBeVisible();
  await expect(ed.getByText("138 / 160")).toBeVisible();
  await expect(ed.getByRole("switch", { name: "Show in Google" })).toBeChecked();
  await expect(page.getByRole("link", { name: /View page/ })).toHaveAttribute("href", "/about");

  for (const theme of themes) {
    await applyTheme(page, theme);
    await editorReady(page, "About");
    await expectMatchesFigma(
      page.locator('[data-slot="pages-edit-header"]'),
      ef.headerGroup,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="pages-edit-header"] h1'),
      ef.pageTitle,
      theme,
    );
    await expectMatchesFigma(
      page.locator('[data-slot="pages-edit-header"] a').first(),
      ef.backLink,
      theme,
    );
    for (const slot of ["pages-content-card", "pages-sections-card"]) {
      const c = page.getByTestId(slot);
      await expectMatchesFigma(c, ef.mainCard, theme);
      await expectMatchesFigma(
        c.locator('[data-slot="pages-card-header"]'),
        slot === "pages-content-card" ? ef.header : ef.headerCaption,
        theme,
      );
      await expectMatchesFigma(c.locator('[data-slot="pages-card-body"]'), ef.body, theme);
    }
    for (const slot of ["pages-visibility-card", "pages-sharing-card"]) {
      const c = page.getByTestId(slot);
      await expectMatchesFigma(c, ef.sideCard, theme);
      await expectMatchesFigma(c.locator('[data-slot="pages-card-header"]'), ef.sideHeader, theme);
      await expectMatchesFigma(c.locator('[data-slot="pages-card-body"]'), ef.sideBody, theme);
    }
    await expectMatchesFigma(
      page.getByTestId("pages-sections-card").locator('[data-slot="pages-toggle"]').first(),
      ef.toggle,
      theme,
    );
  }
  await applyTheme(page, light);

  // The meter warns past 60, saving is not blocked.
  await ed.getByLabel("Meta title").fill("x".repeat(61));
  await expect(ed.locator('[data-slot="pages-meter-title"]')).toHaveAttribute("data-over", "true");
  await expect(ed.getByText("61 / 60")).toBeVisible();

  // Privacy: the last-updated line, no "On this page", the inline error once the text is gone.
  await saveBar(page).getByRole("button", { name: "Discard" }).click();
  await page.goto(`${prodOrigin}/admin/pages/privacy`);
  await editorReady(page, "Privacy Policy");
  await expect(page.getByRole("heading", { name: "On this page" })).toHaveCount(0);
  await expect(page.locator('[data-slot="pages-last-updated"]')).toHaveText(
    "Last updated · Nov 24, 2026",
  );
  await expect(
    page.getByText("Changes to the title, intro or text update this date."),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Text" }).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await expect(page.locator('[data-slot="pages-visible-error"]')).toHaveText(
    "Add the policy text before showing this page.",
  );
  await saveBar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator('[data-slot="pages-error-summary"]')).toBeVisible();
  await expect(page.getByRole("switch", { name: "Show on site" })).toBeFocused();

  // Terms: the legal fields, a page that is not public yet shows "Not published yet" with View page disabled.
  // A Terms row without a content date (as before its first content save), hidden.
  await fx!.db
    .update(sitePages)
    .set({ contentUpdatedAt: null, visible: false })
    .where(eq(sitePages.key, "terms"));
  await saveBar(page).getByRole("button", { name: "Discard" }).click();
  await page.goto(`${prodOrigin}/admin/pages/terms`);
  await editorReady(page, "Terms");
  await expect(page.locator('[data-slot="pages-last-updated"]')).toHaveText("Not published yet");
  await expect(page.getByRole("button", { name: "View page" })).toBeDisabled();
  await context.close();
});

test("[PGS-034] save success, 409 with Reload, offline and 401", async ({ browser }) => {
  const { context, page } = await open(browser, "/admin/pages/privacy");
  await editorReady(page, "Privacy Policy");
  const ed = editor(page);
  const save = saveBar(page).getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();

  // Blur validation with the shared schema.
  await ed.getByLabel("Title", { exact: true }).fill(" ");
  await ed.getByLabel("Title", { exact: true }).blur();
  await expect(ed.getByText("Enter the title")).toBeVisible();

  // Success: the editor stays open with the new version.
  await ed.getByLabel("Title", { exact: true }).fill("Privacy");
  await save.click();
  await expect(page.getByText("Page saved")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/pages\/privacy$/);
  await expect(saveBar(page).locator('[data-slot="admin-save-bar"]')).toHaveAttribute(
    "data-state",
    "saved",
  );
  await ed.getByLabel("Intro").fill("Second save, same editor.");
  await save.click();
  // The second save uses the version the first one answered (no 409): it is stored.
  await expect
    .poll(async () => {
      const res = await fx!.api.get(`${prodOrigin}/api/admin/pages/privacy`);
      return ((await res.json()) as { page: { intro: string } }).page.intro;
    })
    .toBe("Second save, same editor.");
  await expect(page.locator('[data-slot="pages-editor-conflict"]')).toHaveCount(0);
  const fresh = await (await fx!.api.get(`${prodOrigin}/api/admin/pages/privacy`)).json();
  expect(fresh.page).toMatchObject({ title: "Privacy", intro: "Second save, same editor." });

  // 409: the edits stay, the alert's Reload asks first.
  await ed.getByLabel("Intro").fill("Mine");
  await saveElsewhere("privacy");
  await save.click();
  const conflict = page.locator('[data-slot="pages-editor-conflict"]');
  await expect(conflict).toHaveText(
    /This page changed in another tab\. Reload to see the latest\./,
  );
  await expect(conflict).toHaveAttribute("role", "alert");
  await expect(ed.getByLabel("Intro")).toHaveValue("Mine");
  await conflict.getByRole("button", { name: "Reload" }).click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(ed.getByLabel("Intro")).toHaveValue("Mine");
  await conflict.getByRole("button", { name: "Reload" }).click();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(ed.getByLabel("Intro")).toHaveValue("Second save, same editor.");
  await expect(conflict).toHaveCount(0);

  // A failed save is an inline alert with Retry.
  await ed.getByLabel("Intro").fill("Retry me");
  await page.route("**/api/admin/pages/privacy", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({ status: 500, json: { error: { code: "internal", message: "x" } } })
      : route.continue(),
  );
  await save.click();
  const failure = page.locator('[data-slot="pages-editor-failure"]');
  await expect(failure).toContainText("Couldn't save this page. Try again.");
  await page.unroute("**/api/admin/pages/privacy");
  await failure.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Page saved").last()).toBeVisible();

  // Offline: the banner shows and Save is disabled.
  await ed.getByLabel("Intro").fill("Offline edit");
  await context.setOffline(true);
  await expect(page.locator('[data-slot="offline-banner"]')).toBeVisible();
  await expect(save).toBeDisabled();
  await context.setOffline(false);
  await expect(save).toBeEnabled();

  // 401: the session is gone, the save redirects to sign-in.
  await context.clearCookies();
  await save.click();
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=%2Fadmin%2Fpages%2Fprivacy&reason=expired/);
  await context.close();
});

test("[PGS-035] leaving a dirty editor asks with the field count (Back, sidebar, browser Back, reload)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  await rows(page).filter({ hasText: "Terms" }).getByRole("link").first().click();
  await editorReady(page, "Terms");
  const ed = editor(page);
  await ed.getByLabel("Title", { exact: true }).fill("Terms of use");
  await ed.getByRole("switch", { name: "Show in Google" }).click();
  await expect(saveBar(page)).toContainText("2 fields edited");

  const back = page.locator('[data-slot="pages-edit-header"]').getByRole("link", { name: "Pages" });
  await back.click();
  await expect(leaveDialog(page)).toContainText(
    "You changed 2 fields on this page. If you leave now, those changes are lost.",
  );
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Settings" })
    .click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/admin\/pages\/terms$/);
  // Reload: the browser's own beforeunload prompt.
  const dialog = page.waitForEvent("dialog");
  void page.reload().catch(() => {});
  const prompt = await dialog;
  expect(prompt.type()).toBe("beforeunload");
  await prompt.dismiss();
  await expect(ed.getByLabel("Title", { exact: true })).toHaveValue("Terms of use");
  await back.click();
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await listReady(page);
  await context.close();
});

test("[PGS-035] edit, save, edit again: the browser Back asks once and Discard changes leaves the editor", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  await rows(page).filter({ hasText: "Terms" }).getByRole("link").first().click();
  await editorReady(page, "Terms");
  const ed = editor(page);
  await ed.getByLabel("Title", { exact: true }).fill("Terms of use");
  await saveBar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Page saved")).toBeVisible();
  await ed.getByLabel("Intro").fill("Edited again.");
  await page.goBack();
  await expect(leaveDialog(page)).toContainText("You changed 1 field on this page.");
  await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  await listReady(page);
  await context.close();
});

test("[PGS-036] the Not found editor has one card and previews the 404 row (strict Light, Dark, violet)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages/not_found");
  await expect(page.getByRole("heading", { name: "Not found page", level: 1 })).toBeVisible();
  const ed = editor(page);
  await expect(ed.getByLabel("Title", { exact: true })).toHaveAttribute(
    "placeholder",
    "This page wandered off.",
  );
  await expect(ed.getByLabel("Message")).toHaveAttribute(
    "placeholder",
    "The link might be broken, or the page may have moved.",
  );
  await expect(
    ed.getByText("Leave a field empty to use the text shown as its placeholder."),
  ).toBeVisible();
  await expect(ed.getByRole("switch")).toHaveCount(0);
  await expect(ed.locator('[data-slot="rich-text-document"]')).toHaveCount(0);
  await expect(page.getByTestId("pages-sharing-card")).toHaveCount(0);
  const preview = ed.locator('[data-slot="pages-not-found-preview"]');
  await expect(preview.locator('[data-slot="pages-preview-title"]')).toHaveText(
    "This page wandered off.",
  );
  await expect(preview).toContainText("Back home");
  const previewBox = (await preview.locator("[aria-hidden]").first().boundingBox())!;
  expect(Math.round(previewBox.width)).toBe(448);
  for (const theme of themes) {
    await applyTheme(page, theme);
    const c = page.getByTestId("pages-content-card");
    // A theme switch reloads the page: wait for the editor to replace its skeleton (PGS-037) before measuring.
    await expect(c).toBeVisible();
    await expectMatchesFigma(c, ef.mainCard, theme);
    await expectMatchesFigma(c.locator('[data-slot="pages-card-header"]'), ef.headerCaption, theme);
    await expectMatchesFigma(c.locator('[data-slot="pages-card-body"]'), ef.body, theme);
  }
  await applyTheme(page, light);
  await ed.getByLabel("Title", { exact: true }).fill("Lost in Lisbon.");
  await expect(preview.locator('[data-slot="pages-preview-title"]')).toHaveText("Lost in Lisbon.");
  await saveBar(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Page saved")).toBeVisible();
  const visitor = await context.newPage();
  await expect
    .poll(async () => {
      await visitor.goto(`${prodOrigin}/nope-${Date.now()}`);
      return visitor.locator("h1").textContent();
    })
    .toBe("Lost in Lisbon.");
  await context.close();
});

test("[PGS-037] the editor shows the skeleton while it loads; an unknown key is the admin 404", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  // Hold the editor's server answer (after the list's own prefetches settled): the loading boundary shows meanwhile.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2_000);
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/admin/pages/about**", async (route) => {
    await held;
    await route.continue();
  });
  await rows(page).filter({ hasText: "About" }).getByRole("link").first().click();
  const skeleton = page.locator('[role="status"][aria-busy="true"]');
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toContainText("Loading content");
  await expect(skeleton.locator('[data-slot="skeleton-row"]')).toHaveCount(4);
  release();
  await editorReady(page, "About");
  await page.unroute("**/admin/pages/about**");

  await page.goto(`${prodOrigin}/admin/pages/contact`);
  await expect(page.locator('[data-slot="admin-not-found"]')).toContainText("Page not found");
  await expect(page.getByText("This admin page doesn't exist or was moved.")).toBeVisible();
  await expect(page.locator('[data-slot="admin-topbar-breadcrumb"]')).toHaveText(
    /^Admin\s*\/\s*Not found$/,
  );
  await expect(page.locator('[data-slot="pages-editor"]')).toHaveCount(0);
  await context.close();
});

test("[PGS-037] a failed read shows the admin error boundary inside the shell; Retry loads the page once the read works", async ({
  browser,
}) => {
  // A column of `site_pages` is renamed on the test branch for this test only, so the uncached admin read throws (a
  // missing table reads as the defaults, a broken one does not); it is renamed back in `finally`.
  await fx!.db.execute(sql`alter table site_pages rename column intro to intro_e2e_off`);
  let restored = false;
  const restore = async () => {
    if (restored) return;
    restored = true;
    await fx!.db.execute(sql`alter table site_pages rename column intro_e2e_off to intro`);
  };
  try {
    const { context, page } = await open(browser, "/admin/pages");
    const boundary = page.getByText("Couldn't load this page");
    await expect(boundary).toBeVisible();
    await expect(
      page.getByText("Something went wrong while reading the latest data. Try again in a moment."),
    ).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await restore();
    await page.getByRole("button", { name: "Retry" }).click();
    // reset() re-renders the segment; a reload makes the server read again.
    await expect(async () => {
      if (await boundary.isVisible()) await page.reload();
      await expect(rows(page)).toHaveCount(4, { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await context.close();
  } finally {
    await restore();
  }
});

// ----- SEO card -----

test("[PGS-101] the SEO Pages card rows of About and Privacy policy match Figma and save In Google at once", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/seo");
  await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
  const row = (path: string) => page.locator(`[data-slot="seo-page-row"][data-path="${path}"]`);
  const about = row("/about");
  const privacy = row("/privacy");
  await expect(about).toContainText("About");
  await expect(about).toContainText("41 / 60");
  await expect(about).toContainText("138 / 160");
  await expect(about.locator('[data-slot="seo-status"]')).toHaveText("Good");
  await expect(privacy).toContainText("Privacy policy");
  await expect(privacy).toContainText("22 / 60");
  await expect(privacy).toContainText("64 / 160");
  await expect(privacy.locator('[data-slot="seo-status"]')).toHaveText("Hidden from Google");
  await expect(about.getByRole("switch", { name: "Show About in Google" })).toBeChecked();
  await expect(
    privacy.getByRole("switch", { name: "Show Privacy policy in Google" }),
  ).not.toBeChecked();
  await expect(about.getByRole("link", { name: "Edit About" })).toHaveAttribute(
    "href",
    "/admin/pages/about",
  );

  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await expect(about).toBeVisible();
    await expect(privacy).toBeVisible();
    for (const [key, r, status] of [
      ["about", about, sf.good],
      ["privacy", privacy, sf.hidden],
    ] as const) {
      await expectMatchesFigma(r, sf.row, theme);
      await expectMatchesFigma(r.locator("td").first().locator("span").first(), sf.label, theme);
      await expectMatchesFigma(r.locator("td").first().locator("span").nth(1), sf.path, theme);
      const lengths = r.locator('[data-slot="seo-length"]');
      for (const [i, part] of (["title", "description"] as const).entries()) {
        const length = lengths.nth(i);
        await expectMatchesFigma(length, sf.length, theme);
        await expectMatchesFigma(length.locator("span").first(), sf.count, theme);
        await expectMatchesFigma(length.locator("span").nth(1), sf.track, theme);
        await expectMatchesFigma(
          length.locator("span").nth(2),
          { ...sf.fill, width: SEO_ROW_FILLS[key][part] },
          theme,
        );
      }
      await expectMatchesFigma(r.locator('[data-slot="seo-status"]'), status, theme);
      if (key === "about")
        await expectMatchesFigma(r.locator('[data-slot="seo-page-edit"]'), sf.edit, theme);
    }
  }
  await applyTheme(page, light);
  await expect(about).toBeVisible();
  // Figma centres the 25-high length stacks at y = 18.5: their tracks are masked and pinned by the strict layer. The
  // one svg is the 16px pencil-edit-02 (Figma snaps its 1.5px strokes differently: 43 pixels measured, as Education).
  // The Off switch's thumb (Figma's 16px circle at x = 3, anti-aliased differently: 19 pixels) is masked too; the
  // shared Switch has its own strict and visual layers (switch.spec.ts).
  const tracks = (r: typeof about) => [
    ...[0, 1].map((i) => r.locator('[data-slot="seo-length"]').nth(i).locator("span").nth(1)),
    r.locator('[data-slot="switch-thumb"]'),
  ];
  await expectScreenshotMatchesFigma(about, "pages-seo-row-about", {
    maskElements: tracks(about),
    cornerCap: 24,
    iconBudget: 40,
  });
  await expectScreenshotMatchesFigma(privacy, "pages-seo-row-privacy", {
    maskElements: tracks(privacy),
    cornerCap: 24,
    iconBudget: 40,
  });

  // The switch saves at once.
  await privacy.getByRole("switch", { name: "Show Privacy policy in Google" }).click();
  await expect(page.getByText("Privacy policy shown in Google")).toBeVisible();
  await expect(
    privacy.getByRole("switch", { name: "Show Privacy policy in Google" }),
  ).toBeChecked();
  const saved = await (await fx!.api.get(`${prodOrigin}/api/admin/pages/privacy`)).json();
  expect(saved.page.indexed).toBe(true);
  await expect(privacy.locator('[data-slot="seo-status"]')).toHaveText("Good");

  // A failure puts it back.
  await page.route("**/api/admin/pages/privacy/indexed", (route) =>
    route.fulfill({ status: 500, json: { error: { code: "internal", message: "x" } } }),
  );
  await privacy.getByRole("switch", { name: "Show Privacy policy in Google" }).click();
  await expect(page.getByText("Couldn't save changes")).toBeVisible();
  await expect(
    privacy.getByRole("switch", { name: "Show Privacy policy in Google" }),
  ).toBeChecked();
  await page.unroute("**/api/admin/pages/privacy/indexed");

  // A 409 reloads the card: another tab hid About from Google meanwhile.
  await savePage(fx!.api, "about", (p) => ({ ...contentFields(p), indexed: false }));
  await about.getByRole("switch", { name: "Show About in Google" }).click();
  await expect(page.getByText("About changed elsewhere")).toBeVisible();
  await expect(about.getByRole("switch", { name: "Show About in Google" })).not.toBeChecked();
  await expect(about.locator('[data-slot="seo-status"]')).toHaveText("Hidden from Google");
  await about.getByRole("link", { name: "Edit About" }).click();
  await editorReady(page, "About");
  await context.close();
});

// ----- Accessibility -----

test("[PGS-111] axe: the list with the Footer card, the editors, the Not found editor and the leave dialog (1440, Light and Dark)", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "/admin/pages");
  await listReady(page);
  // Each screen is checked once it has settled (its one h1 rendered, no loading boundary left): a loading boundary
  // still on screen has no h1.
  const axe = async (include?: string) => {
    await expect(page.locator('[role="status"][aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCount(1);
    const builder = new AxeBuilder({ page });
    return (include ? builder.include(include) : builder).analyze();
  };
  for (const theme of [light, dark]) {
    await applyTheme(page, theme);
    await page.goto(`${prodOrigin}/admin/pages`);
    await listReady(page);
    expect((await axe()).violations).toEqual([]);
    for (const [key, name] of [
      ["about", "About"],
      ["privacy", "Privacy Policy"],
      ["terms", "Terms"],
    ] as const) {
      await page.goto(`${prodOrigin}/admin/pages/${key}`);
      await editorReady(page, name);
      expect((await axe()).violations).toEqual([]);
    }
    await page.goto(`${prodOrigin}/admin/pages/not_found`);
    await expect(page.getByRole("heading", { name: "Not found page", level: 1 })).toBeVisible();
    expect((await axe()).violations).toEqual([]);
    await editor(page).getByLabel("Title", { exact: true }).fill("x");
    await page
      .getByRole("navigation", { name: "Admin" })
      .getByRole("link", { name: "SEO" })
      .click();
    await expect(leaveDialog(page)).toBeVisible();
    expect((await axe('[role="dialog"]')).violations).toEqual([]);
    await leaveDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(page.getByRole("heading", { name: "SEO", level: 1 })).toBeVisible();
  }
  // Every field has its label and its helper and error described (the counter is shown, not announced: the shared
  // Input / Textarea rule, it changes with every keystroke).
  await page.goto(`${prodOrigin}/admin/pages/privacy`);
  await editorReady(page, "Privacy Policy");
  await expect(page.getByRole("switch", { name: "Show on site" })).toHaveAccessibleDescription(
    /^Visitors can open this page and find it in the footer\. Last updated · .+ Changes to the title, intro or text update this date\.$/,
  );
  await expect(page.getByRole("switch", { name: "Show in Google" })).toHaveAccessibleDescription(
    "Let search engines list this page.",
  );
  await expect(editor(page).getByLabel("Meta title")).toHaveAccessibleDescription(
    "Shown as the blue link in Google. Aim for under 60.",
  );
  await page.goto(`${prodOrigin}/admin/pages/about`);
  await editorReady(page, "About");
  for (const name of ["Experience", "Education", "Tech stack"]) {
    await expect(page.getByRole("switch", { name })).toHaveAccessibleDescription(
      `The ${name} section from your homepage.`,
    );
  }
  await page.goto(`${prodOrigin}/admin/pages/privacy`);
  await editorReady(page, "Privacy Policy");
  const intro = editor(page).getByLabel("Intro");
  await expect(intro).toHaveAccessibleDescription(/Shown under the title\./);
  await intro.fill("x".repeat(241));
  await intro.blur();
  await expect(intro).toHaveAccessibleDescription("Keep the intro under 240 characters");
  await context.close();
});
