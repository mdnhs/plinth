import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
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
import { contactSettingsFigma as cf } from "../../src/features/messages/components/settings/contact-settings.figma";
import { settingsFigma } from "../../src/features/site-settings/components/settings.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { contactSettings, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { chipFigma } from "../../src/shared/ui/chip/chip.figma";
import { switchFigma } from "../../src/shared/ui/switch/switch.figma";
import { ADMIN_CONTACT_EMAIL, ADMIN_CONTACT_SETTINGS } from "../fixtures/messages/admin";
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

const ip = () => `10.99.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only1440 = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "runs on desktop-1440");

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

async function resetSettings(target: Db) {
  await seed(target);
  await seedSample(target).catch(() => {});
  await target.delete(contactSettings);
  await target
    .insert(contactSettings)
    .values({ id: 1, ...ADMIN_CONTACT_SETTINGS, retentionDays: 365 });
  await target
    .update(siteSettings)
    .set({ contactEmail: ADMIN_CONTACT_EMAIL })
    .where(eq(siteSettings.id, 1));
}

async function readSettings() {
  const [row] = await db!.select().from(contactSettings).where(eq(contactSettings.id, 1));
  return row!;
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

async function openPage(browser: Browser, path = "/admin/settings#contact") {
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

test.afterAll(async () => {
  if (db && owner) await db.delete(user).where(eq(user.id, owner.id));
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  only1440(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await resetSettings(db!);
});

const formCard = (page: Page) =>
  page.locator('[data-slot="settings-card"][data-section="contact"]');
const pageCard = (page: Page) =>
  page.locator('[data-slot="settings-card"][data-section="contact-page"]');
const toastWith = (page: Page, title: string) =>
  page.locator('[data-slot="toast"]').filter({ hasText: title });

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(formCard(page)).toBeVisible();
}

// ----- Figma -----

test("[MSG-062] the sub-nav lists Contact form between SEO & sharing and Account & security as drawn in 99:3558 (strict Light/Dark/violet, visual Light)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/settings");
  await ready(page);
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await expect(nav.getByRole("link")).toHaveText([
    "General",
    "Appearance",
    "SEO & sharing",
    "Contact form",
    "Account & security",
    "Storage",
    "GitHub",
  ]);
  const item = nav.getByRole("link", { name: "Contact form" });
  await expect(item).toHaveAttribute("href", "#contact");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(
      item,
      { ...cf.subNavItem, width: 200, height: 36, font: "label-nav", lineHeight: 20 },
      theme,
    );
    await expectMatchesFigma(nav, { width: 200, gap: 2, radius: 0 }, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectScreenshotMatchesFigma(item, "settings-subnav-contact");
  await context.close();
});

test("[MSG-063] the Contact form card: the drawn Spam protection row and Topics chip input match 99:3684 (strict Light/Dark/violet, visual Light); the undrawn rows strict", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const card = formCard(page);
  await expect(card.locator("h2")).toHaveText("Contact form");
  await expect(card).toContainText("What happens when someone sends a message through Let’s Talk.");
  await expect(card).not.toContainText("Email me for every new message");
  await expect(card).not.toContainText("Auto-reply to the sender");
  const spam = card.locator('[data-slot="contact-toggle-spam"]');
  const accept = card.locator('[data-slot="contact-toggle-form"]');
  const box = card.locator('[data-slot="contact-topics-box"]');
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, cf.card, theme);
    await expectMatchesFigma(card.locator('[data-slot="settings-card-header"]'), cf.header, theme);
    await expectMatchesFigma(card.locator('[data-slot="settings-card-body"]'), cf.body, theme);
    for (const row of [spam, accept]) {
      await expectMatchesFigma(row, cf.toggle, theme);
      await expectMatchesFigma(row.locator("span").first(), cf.toggleTitle, theme);
      await expectMatchesFigma(row.locator("span").nth(1), cf.toggleHelper, theme);
      await expectMatchesFigma(row.getByRole("switch"), switchFigma.on, theme);
    }
    await expectMatchesFigma(box, { ...cf.chipBox, height: 44 }, theme);
    await expectMatchesFigma(
      box.locator('[data-slot="chip"]').first(),
      { ...chipFigma.chip, width: undefined },
      theme,
    );
    await expectMatchesFigma(
      card.getByRole("combobox", { name: "Delete done messages after" }),
      { height: 44, radius: 8, border: { width: 1, color: "input" }, background: "background" },
      theme,
    );
  }
  await applyTheme(page, light);
  await ready(page);
  await spam.scrollIntoViewIfNeeded();
  await expectScreenshotMatchesFigma(spam, "settings-contact-spam");
  await expectScreenshotMatchesFigma(box, "settings-contact-topics", {
    iconBudget: 12,
    // Chrome's fractional label widths move each of the five chips' right edge and × a little (measured 136 beyond
    // the icon budget); the chip box itself is pinned by the strict layer and the Chip by its own baseline.
    extraBudget: 140,
    maskElements: [box.locator("input")],
  });
  await context.close();
});

test("[MSG-064] the Let's Talk & contact page card in the Settings card look 99:3570 (strict Light/Dark/violet)", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const card = pageCard(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(card, settingsFigma.card, theme);
    await expectMatchesFigma(
      card.locator('[data-slot="settings-card-header"]'),
      settingsFigma.header,
      theme,
    );
    await expectMatchesFigma(
      card.locator('[data-slot="settings-card-body"]'),
      settingsFigma.body,
      theme,
    );
    await expectMatchesFigma(
      card.locator('[data-slot="settings-card-footer"]'),
      settingsFigma.footer,
      theme,
    );
    await expectMatchesFigma(card.locator('[data-slot="contact-toggle-page"]'), cf.toggle, theme);
  }
  await context.close();
});

// ----- Journeys -----

test("[MSG-063] Accept messages and Spam protection save at once with the version", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const before = await readSettings();
  await formCard(page).getByRole("switch", { name: "Accept messages" }).click();
  await expect(toastWith(page, "Contact form saved")).toBeVisible();
  await expect.poll(async () => (await readSettings()).formEnabled).toBe(false);
  await formCard(page).getByRole("switch", { name: "Spam protection" }).click();
  await expect.poll(async () => (await readSettings()).spamProtection).toBe(false);
  expect((await readSettings()).version).toBe(before.version + 2);
  await expect(formCard(page).getByRole("button", { name: "Save contact form" })).toBeDisabled();
  await page.reload();
  await expect(formCard(page).getByRole("switch", { name: "Accept messages" })).not.toBeChecked();
  await context.close();
});

test("[MSG-063] topics: add, remove and a duplicate (any case) refused; Save contact form stores them", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const card = formCard(page);
  const input = card.getByLabel("Topics");
  await input.fill("Mentoring");
  await input.press("Enter");
  await input.fill("job");
  await input.press("Enter");
  await expect(card.locator('[data-slot="contact-topics-box"] [data-slot="chip"]')).toHaveText([
    ...ADMIN_CONTACT_SETTINGS.topics,
    "Mentoring",
  ]);
  await card.getByRole("button", { name: "Remove Speaking" }).click();
  await card.getByRole("button", { name: "Save contact form" }).click();
  await expect(toastWith(page, "Contact form saved")).toBeVisible();
  await expect
    .poll(async () => (await readSettings()).topics)
    .toEqual(["Job", "Freelance", "Collaboration", "Just saying hi", "Mentoring"]);
  await context.close();
});

test("[MSG-063] quick replies (up to five, add and remove) and the retention select save with Save contact form; a dirty card guards leaving", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const card = formCard(page);
  await card.getByRole("button", { name: "Remove quick reply 1" }).click();
  await card.getByRole("button", { name: "Add quick reply" }).click();
  await card.getByRole("textbox", { name: "Quick reply 2" }).fill("I’ll get back to you this week");
  for (let i = 0; i < 3; i += 1)
    await card.getByRole("button", { name: "Add quick reply" }).click();
  await expect(card.getByRole("button", { name: "Add quick reply" })).toBeDisabled();
  for (const n of [5, 4, 3])
    await card.getByRole("button", { name: `Remove quick reply ${n}` }).click();
  await card
    .getByRole("combobox", { name: "Delete done messages after" })
    .selectOption({ label: "Never" });
  await page.getByRole("link", { name: "Overview" }).first().click();
  await expect(page.getByRole("dialog").filter({ hasText: "Leave without saving?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Save contact form" }).click();
  await expect(toastWith(page, "Contact form saved")).toBeVisible();
  await expect
    .poll(async () => {
      const s = await readSettings();
      return [s.quickReplies, s.retentionDays];
    })
    .toEqual([["Let’s schedule a call", "I’ll get back to you this week"], null]);
  await context.close();
});

test("[MSG-064] the page card saves the reply time, Book a call, title, intro and body; a bad link is a field error; a stale version answers 409", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser);
  await ready(page);
  const card = pageCard(page);
  await card.getByLabel("Book a call label").fill("Book a 15-min call");
  await card.getByLabel("Book a call link").fill("http://cal.example.test/x");
  await card.getByRole("button", { name: "Save contact page" }).click();
  await expect(card.getByText("Enter a full https:// link")).toBeVisible();
  await card.getByLabel("Book a call link").fill("https://cal.example.test/alex/15min");
  await card.getByLabel("Reply time").fill("Usually replies within a day");
  await card.getByLabel("Page title").fill("Say hello");
  await card.getByLabel("Intro").fill("A short intro.");
  await card.getByRole("button", { name: "Save contact page" }).click();
  await expect(toastWith(page, "Contact page saved")).toBeVisible();
  await page.reload();
  await expect(pageCard(page).getByLabel("Page title")).toHaveValue("Say hello");
  await expect(pageCard(page).getByLabel("Reply time")).toHaveValue("Usually replies within a day");
  const s = await readSettings();
  expect([s.pageTitle, s.pageIntro, s.bookCallUrl]).toEqual([
    "Say hello",
    "A short intro.",
    "https://cal.example.test/alex/15min",
  ]);
  // A second tab saves first: this card's save answers 409 and offers Reload.
  await db!
    .update(contactSettings)
    .set({ version: s.version + 1 })
    .where(eq(contactSettings.id, 1));
  await pageCard(page).getByLabel("Intro").fill("Changed here.");
  await pageCard(page).getByRole("button", { name: "Save contact page" }).click();
  const conflict = toastWith(page, "The contact settings changed in another tab.");
  await expect(conflict).toBeVisible();
  expect((await readSettings()).pageIntro).toBe("A short intro.");
  const reread = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/contact-settings") && r.request().method() === "GET",
  );
  await conflict.getByRole("button", { name: "Reload" }).click();
  await reread;
  // Show the contact page saves at once.
  await pageCard(page).getByRole("switch", { name: "Show the contact page" }).click();
  await expect.poll(async () => (await readSettings()).pageVisible).toBe(false);
  await context.close();
});

test("[MSG-062] the mobile Site row 'Contact form' reaches /admin/settings#contact", async ({
  browser,
}) => {
  const { context, page } = await openPage(browser, "/admin/site");
  const link = page.getByRole("link", { name: "Contact form" });
  await expect(link).toHaveAttribute("href", "/admin/settings#contact");
  await link.click();
  await expect(page).toHaveURL(`${prodOrigin}/admin/settings#contact`);
  await expect(formCard(page)).toBeInViewport();
  await context.close();
});

test("[MSG-096] axe: the contact settings cards, Light and Dark", async ({ browser }) => {
  const { context, page } = await openPage(browser);
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    for (const id of ["contact", "contact-page"]) {
      const result = await new AxeBuilder({ page })
        .include(`[data-slot="settings-card"][data-section="${id}"]`)
        .analyze();
      expect(result.violations).toEqual([]);
    }
  }
  await context.close();
});
