import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { contactPageFigma } from "../../src/features/messages/components/public/contact-page.figma";
import {
  letsTalkSectionFigma,
  type Width,
} from "../../src/features/messages/components/public/lets-talk-public.figma";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_SETTINGS } from "../fixtures/contact/public";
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
 * The Contact page (MSG-076, MSG-080..MSG-082) against the production server on the test branch: the drawn rows
 * (strict) at the four widths, the route's visibility and 404s, the SEO tags and sitemap, and publish-then-fetch of
 * the cached reads on `/` and `/contact`. Data rules run once at 1440.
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

/** Reloads until `check` passes: a cached page follows a write on the next request after revalidation. */
async function eventually(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(`${prodOrigin}${path}`);
    await check();
  }).toPass({ timeout: 20_000 });
}

async function strictPage(page: Page, w: Width, theme: E2eTheme, withBody: boolean) {
  await setPageTheme(page, theme.mode, theme.accent);
  const f = contactPageFigma(w);
  const c = letsTalkSectionFigma(w);
  await expectMatchesFigma(slot(page, "contact-page-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slot(page, "contact-page-home"), f.back, theme);
  await expectMatchesFigma(slot(page, "contact-page-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "contact-page-intro"), f.intro, theme);
  await expectMatchesFigma(slot(page, "contact-page-content-inner"), c.contentInner, theme);
  await expectMatchesFigma(slot(page, "lets-talk-inbox"), c.inbox, theme);
  await expectMatchesFigma(slot(page, "lets-talk-form"), c.form, theme);
  await expectMatchesFigma(slot(page, "lets-talk-connect"), c.connect, theme);
  if (withBody) await expectMatchesFigma(slot(page, "contact-page-body-inner"), f.bodyInner, theme);
}

const field_ = (page: Page) =>
  letsTalk(page).locator('[data-slot="lets-talk-input"] input:not([name=contact_ref])');

// ----- Figma -----

test("[MSG-081] the page rows equal the Figma page at the four widths (strict and pixel Light; a page without body)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await openContact(page, "/contact");
  await expect(slot(page, "contact-page-title")).toHaveText(PUBLIC_CONTACT_SETTINGS.pageTitle);
  await expect(slot(page, "contact-page-intro")).toHaveText(PUBLIC_CONTACT_SETTINGS.pageIntro);
  await expect(slot(page, "contact-page-body-inner")).toContainText("Good to know");
  await strictPage(page, w, light, true);
  await setPageTheme(page, "light", "green");
  await expectScreenshotMatchesFigma(page.locator("main"), "contact-page", {
    maskElements: [
      ...(await stripeMasks(page)),
      // As on the home section (docs/testing.md): Next's 40% look while step 1 is empty (MSG-072), and the 768 Copy
      // button Figma centres on a half pixel, the 390 one Figma packs 2px short of the row's end.
      slot(page, "lets-talk-next"),
      ...(w === 768 || w === 390 ? [slot(page, "lets-talk-copy")] : []),
    ],
    iconBudget: 33,
  });
  if (w === 1440 || w === 390) {
    // Without body text the body row and its divider are left out.
    await setContactSettings(fx!.api, { pageBody: null });
    await eventually(page, "/contact", async () => {
      await expect(slot(page, "contact-page-body-row")).toHaveCount(0);
    });
    await expect(field_(page)).toBeEnabled();
    await strictPage(page, w, light, false);
  }
});

test("[MSG-097] the Contact page passes the strict layer in Dark and in violet at 1440 and 390", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await openContact(page, "/contact");
  await strictPage(page, w, dark, true);
  await strictPage(page, w, violet, true);
});

// ----- Route -----

test("[MSG-080] /contact renders while visible with content; hidden, empty and /contact/x answer 404", async ({
  page,
}, info) => {
  once(info);
  const ok = await page.goto(`${prodOrigin}/contact`);
  expect(ok?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    PUBLIC_CONTACT_SETTINGS.pageTitle,
  );
  await expect(slot(page, "contact-page-home")).toHaveAttribute("href", "/");
  await expect(letsTalk(page)).toBeVisible();

  const nested = await page.goto(`${prodOrigin}/contact/x`);
  expect(nested?.status()).toBe(404);

  // An empty title falls back to "Let’s talk"; an empty intro is left out.
  await setContactSettings(fx!.api, { pageTitle: "", pageIntro: "" });
  await eventually(page, "/contact", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Let’s talk");
  });
  await expect(slot(page, "contact-page-intro")).toHaveCount(0);

  await setContactSettings(fx!.api, { pageVisible: false });
  const hidden = await page.goto(`${prodOrigin}/contact`);
  expect(hidden?.status()).toBe(404);

  await setContactSettings(fx!.api, {
    pageVisible: true,
    replyTimeLabel: "",
    bookCallLabel: "",
    bookCallUrl: null,
    formEnabled: false,
  });
  await setContactEmail(fx!.api, null);
  await setSocials(fx!.api, []);
  const empty = await page.goto(`${prodOrigin}/contact`);
  expect(empty?.status()).toBe(404);
});

// ----- SEO -----

test("[MSG-082] the meta tags, the canonical, noindex when the page asks for it, and the sitemap entry", async ({
  page,
  request,
}, info) => {
  once(info);
  await setContactSettings(fx!.api, {
    pageMetaTitle: "Contact Alex",
    pageMetaDescription: "Write to Alex about roles and projects.",
  });
  await eventually(page, "/contact", async () => {
    await expect(page).toHaveTitle(/Contact Alex/);
  });
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Write to Alex about roles and projects.",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/contact$/);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  // No structured data carries the email.
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join("\n")).not.toContain(PUBLIC_CONTACT_EMAIL);
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(sitemap).toContain("/contact</loc>");

  await setContactSettings(fx!.api, { pageIndexed: false });
  await eventually(page, "/contact", async () => {
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
  await expect(async () => {
    const next = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
    expect(next).not.toContain("/contact</loc>");
  }).toPass({ timeout: 20_000 });
});

// ----- Cache -----

test("[MSG-076] a reply-time label, contact email, form switch and page title change reach / and /contact without a redeploy", async ({
  page,
}, info) => {
  once(info);
  // Both pages are loaded first, so stale cached renders exist.
  await openContact(page, "/");
  await openContact(page, "/contact");

  await setContactSettings(fx!.api, { replyTimeLabel: "Replies within a week" });
  for (const path of ["/", "/contact"])
    await eventually(page, path, async () => {
      await expect(slot(page, "lets-talk-reply-time")).toHaveText("Replies within a week");
    });

  await setContactEmail(fx!.api, "new@example.test");
  for (const path of ["/", "/contact"])
    await eventually(page, path, async () => {
      await expect(slot(page, "lets-talk-email")).toHaveText("new@example.test");
    });

  await setContactSettings(fx!.api, { formEnabled: false });
  for (const path of ["/", "/contact"])
    await eventually(page, path, async () => {
      await expect(slot(page, "lets-talk-form")).toHaveCount(0);
    });

  await setContactSettings(fx!.api, { pageTitle: "Say hello" });
  await eventually(page, "/contact", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Say hello");
  });
  // The layout entry hides the home section without touching the page.
  await setContactLayout(fx!.api, { visible: false });
  await eventually(page, "/", async () => {
    await expect(letsTalk(page)).toHaveCount(0);
  });
});
