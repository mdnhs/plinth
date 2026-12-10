import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  letsTalkSectionFigma,
  type Width,
} from "../../src/features/messages/components/public/lets-talk-public.figma";
import { project } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  LONG_EMAIL,
  PUBLIC_CONTACT_EMAIL,
  PUBLIC_CONTACT_SECTION,
  PUBLIC_CONTACT_SETTINGS,
  PUBLIC_HANDLES,
  PUBLIC_SOCIALS,
} from "../fixtures/contact/public";
import {
  letsTalk,
  openContact,
  seedPublicContact,
  setContactEmail,
  setContactLayout,
  setContactSettings,
  setSocials,
  slot,
} from "../support/contact-public";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  setPageTheme,
  stripeMasks,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The home Let's Talk section (MSG-011, MSG-043, MSG-070, MSG-071, MSG-097) against the production server on the test
 * branch: the Figma rows at the four widths (strict and pixel layers) with the drawn fixture, the blocks and their
 * links, the Copy button and the section's place and visibility. Data rules run once, at 1440.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const WIDTHS = {
  "desktop-1920": 1920,
  "desktop-1440": 1440,
  "tablet-768": 768,
  "mobile-390": 390,
} as const;
const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
const once = (info: TestInfo) => test.skip(widthOf(info) !== 1440, "data rule, once at 1440");
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };

test.beforeAll(async ({ playwright }) => {
  await dbLock.acquire();
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) await seedPublicContact(fx).catch(() => {});
  await fx?.close();
  await dbLock.release();
});

test.beforeEach(async ({}, info) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  test.skip(!(info.project.name in WIDTHS), "public viewports only");
  await seedPublicContact(fx!);
});

async function strictSection(page: Page, w: Width, theme: E2eTheme) {
  await setPageTheme(page, theme.mode, theme.accent);
  const f = letsTalkSectionFigma(w);
  const s = (name: string) => letsTalk(page).locator(`[data-slot="${name}"]`);
  await expectMatchesFigma(s("contact-header-row"), f.headerRow, theme);
  await expectMatchesFigma(s("contact-header-inner"), f.headerInner, theme);
  const header = letsTalk(page).locator('[data-slot="section-header"]');
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(s("contact-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(s("lets-talk-content"), f.content, theme);
  await expectMatchesFigma(s("lets-talk-inbox"), f.inbox, theme);
  await expectMatchesFigma(s("lets-talk-inbox").locator("p").first(), f.eyebrow, theme);
  await expectMatchesFigma(s("lets-talk-email"), f.email, theme);
  await expectMatchesFigma(s("lets-talk-copy"), f.copy, theme);
  await expectMatchesFigma(s("lets-talk-reply-time"), f.replyTime, theme);
  await expectMatchesFigma(s("lets-talk-book-call"), f.bookCall, theme);
  await expectMatchesFigma(s("lets-talk-separator"), f.separator, theme);
  await expectMatchesFigma(s("lets-talk-form"), f.form, theme);
  await expectMatchesFigma(s("lets-talk-form").locator("label"), f.question, theme);
  await expectMatchesFigma(s("lets-talk-input"), f.input, theme);
  await expectMatchesFigma(s("lets-talk-next"), f.next, theme);
  await expectMatchesFigma(s("lets-talk-connect"), f.connect, theme);
  for (const i of [0, 3]) await expectMatchesFigma(s("lets-talk-social").nth(i), f.social, theme);
}

// ----- Figma -----

test("[MSG-071] the section rows equal the Figma rows at the four widths (strict and pixel layers, Light)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openContact(page, "/");
  await strictSection(page, w, light);
  await setPageTheme(page, "light", "green");
  await expectScreenshotMatchesFigma(letsTalk(page), "contact-home-section", {
    // The hatch phase depends on the page height above the section (OD-133), as the other home sections.
    maskElements: [
      ...(await stripeMasks(page)),
      // Next keeps its 40% look while the empty step-1 value is invalid (MSG-072, spec ruling); Figma draws the
      // resting button at full opacity. Its box, radius and fill token are the strict layer's.
      slot(page, "lets-talk-next"),
      // 768: Figma centres the 40px Copy button in the 53px email row on a half pixel (y 6.5, `65:4149`); 390: Figma
      // packs it 10px after its 248px email, 2px short of the row's end (x 258, `65:2253`), where Chrome's email is
      // 250.5 wide and the row is justify-between. Its size, radius, border and fill are the strict layer's.
      ...(w === 768 || w === 390 ? [slot(page, "lets-talk-copy")] : []),
    ],
    // The icons (copy, calendar, arrow, the four Connect glyphs) differ on their anti-aliasing: measured 180 at 1440
    // (globe-02 57, the others 5 to 21; docs/testing.md), allowed about 15% above.
    iconBudget: 33,
  });
});

test("[MSG-097] the section passes the strict layer in Dark and in violet at 1440 and 390 (the reply pill stays success)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openContact(page, "/");
  await strictSection(page, w, dark);
  await strictSection(page, w, violet);
});

// ----- Content -----

test("[MSG-070] the section renders last with id contact, and is left out when hidden or empty", async ({
  page,
}, info) => {
  once(info);
  await openContact(page, "/");
  const last = page.locator("main > section").last();
  await expect(last).toHaveAttribute("id", "contact");
  await expect(last.locator("h2")).toHaveText(PUBLIC_CONTACT_SECTION.title);

  await setContactLayout(fx!.api, { visible: false });
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(page.locator("#hero")).toBeVisible();
    await expect(letsTalk(page)).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });

  await setContactLayout(fx!.api);
  await setContactEmail(fx!.api, null);
  await setContactSettings(fx!.api, {
    replyTimeLabel: "",
    bookCallLabel: "",
    bookCallUrl: null,
    formEnabled: false,
  });
  await setSocials(fx!.api, []);
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await expect(letsTalk(page)).toHaveCount(0);
});

test("[MSG-011] each block renders only with its content: no email, no socials, form off", async ({
  page,
}, info) => {
  once(info);
  // No email: the Direct inbox and its Availability are left out (Availability sits inside it), and so is the
  // separator above the form; the form and Connect stay.
  await setContactEmail(fx!.api, null);
  await openContact(page, "/");
  await expect(slot(page, "lets-talk-inbox")).toHaveCount(0);
  await expect(slot(page, "lets-talk-reply-time")).toHaveCount(0);
  await expect(slot(page, "lets-talk-separator")).toHaveCount(0);
  await expect(slot(page, "lets-talk-form")).toBeVisible();
  await expect(slot(page, "lets-talk-connect")).toBeVisible();

  // The email back, no socials and the form off: only the Direct inbox, without a separator.
  await setContactEmail(fx!.api, PUBLIC_CONTACT_EMAIL);
  await setSocials(fx!.api, []);
  await setContactSettings(fx!.api, { formEnabled: false });
  await page.goto(`${prodOrigin}/`);
  await expect(slot(page, "lets-talk-inbox")).toBeVisible();
  await expect(slot(page, "lets-talk-availability")).toBeVisible();
  await expect(slot(page, "lets-talk-connect")).toHaveCount(0);
  await expect(slot(page, "lets-talk-form")).toHaveCount(0);
  await expect(slot(page, "lets-talk-separator")).toHaveCount(0);
});

test("[MSG-071] the blocks, the Book a call and Connect links, Copy granted and denied, and a long email wrapping", async ({
  page,
  context,
}, info) => {
  once(info);
  await openContact(page, "/");
  const email = slot(page, "lets-talk-email");
  await expect(email).toHaveText(PUBLIC_CONTACT_EMAIL);
  await expect(email).toHaveAttribute("href", `mailto:${PUBLIC_CONTACT_EMAIL}`);

  const book = slot(page, "lets-talk-book-call");
  await expect(book).toHaveAttribute("href", PUBLIC_CONTACT_SETTINGS.bookCallUrl);
  await expect(book).toHaveAttribute("target", "_blank");
  await expect(book).toHaveAttribute("rel", "noopener noreferrer");
  await expect(book.locator(".sr-only")).toHaveText("(opens in a new tab)");
  await expect(book).toContainText(PUBLIC_CONTACT_SETTINGS.bookCallLabel);

  const socials = slot(page, "lets-talk-social");
  await expect(socials).toHaveCount(PUBLIC_SOCIALS.length);
  for (const [i, social] of PUBLIC_SOCIALS.entries()) {
    await expect(socials.nth(i)).toHaveAttribute("href", social.url);
    await expect(socials.nth(i)).toHaveAttribute("rel", "me noopener");
    await expect(socials.nth(i)).toHaveAttribute("target", "_blank");
    await expect(socials.nth(i).locator(".sr-only")).toContainText("(opens in a new tab)");
    await expect(socials.nth(i)).toContainText(PUBLIC_HANDLES[i]!);
  }

  // Copy with the clipboard granted: "Copied" for two seconds, the address on the clipboard.
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const copy = slot(page, "lets-talk-copy");
  await copy.click();
  await expect(copy).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PUBLIC_CONTACT_EMAIL);
  await expect(page.getByRole("status").filter({ hasText: "Email copied" })).toHaveCount(1);
  await expect(copy).toContainText("Copy", { timeout: 4_000 });
  await expect(copy).not.toContainText("Copied");

  // Denied: the address is selected and the hint says how to copy it.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
  });
  await copy.click();
  await expect(page.getByText("Press Ctrl+C to copy")).toHaveCount(1);
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(PUBLIC_CONTACT_EMAIL);

  // A long address wraps inside the column instead of overflowing it.
  await setContactEmail(fx!.api, LONG_EMAIL);
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: heavier page): wait for the
  // long address before measuring.
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(slot(page, "lets-talk-email")).toContainText(LONG_EMAIL.slice(0, 20), {
      timeout: 1_000,
    });
  }).toPass({ timeout: 30_000 });
  await letsTalk(page).scrollIntoViewIfNeeded();
  const row = slot(page, "lets-talk-email-row");
  const rowBox = (await row.boundingBox())!;
  const emailBox = (await slot(page, "lets-talk-email").boundingBox())!;
  expect(emailBox.x + emailBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5);
  expect(emailBox.height).toBeGreaterThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("[MSG-043] Contact Me points at the section on / and at /contact elsewhere; without the section it points at /contact", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1920 && w !== 390, "1920 and 390");
  const heroCta = () =>
    page.locator("#hero").getByRole("link", { name: "Contact Me", exact: true });
  const topBarContact = () =>
    page
      .locator('[data-slot="home-top-bar"]')
      .getByRole("link", { name: "Contact Me", exact: true });

  await openContact(page, "/");
  await expect(heroCta()).toHaveAttribute("href", "#contact");
  // The bar that appears once the hero scrolls away: the navbar Contact at 1920; the mail button and the menu's
  // last row "Let’s Talk" at 390.
  await page.evaluate(() => {
    const hero = document.getElementById("hero")!;
    window.scrollTo(0, hero.getBoundingClientRect().bottom + window.scrollY + 50);
  });
  const bar = page.locator('[data-slot="home-navbar"]');
  await expect(bar).toHaveAttribute("data-revealed", "true");
  if (w === 390) {
    await expect(bar.locator('[data-slot="mobile-navbar-contact"]')).toHaveAttribute(
      "href",
      "#contact",
    );
    await bar.getByRole("button", { name: "Open menu" }).click();
    await expect(
      page.getByRole("dialog").getByRole("link", { name: "Let’s Talk" }),
    ).toHaveAttribute("href", "#contact");
    await page.getByRole("button", { name: "Close menu" }).click();
  } else {
    await expect(
      bar.locator('[data-slot="sticky-navbar"]').getByRole("link", { name: "Contact" }),
    ).toHaveAttribute("href", "#contact");
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await heroCta().click();
  await expect(letsTalk(page)).toBeInViewport();

  // Elsewhere: a project page leads to /contact; /contact itself to its own content row.
  const [first] = await fx!.db.select({ slug: project.slug }).from(project).limit(1);
  await page.goto(`${prodOrigin}/projects/${first!.slug}`);
  await expect(topBarContact()).toHaveAttribute("href", "/contact");
  await page.goto(`${prodOrigin}/contact`);
  await expect(topBarContact()).toHaveAttribute("href", "#contact");

  // Without the home section, / points at the Contact page.
  await setContactLayout(fx!.api, { visible: false });
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(heroCta()).toHaveAttribute("href", "/contact", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
});
