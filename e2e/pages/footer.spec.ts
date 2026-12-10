import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  barOffsets,
  contentOf,
  footerBottomFigma,
  NAV_LINK_WIDTHS,
  siteFooterFigma,
  type Width,
} from "../../src/features/pages/components/public/site-footer.figma";
import { profile, siteSettings } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { DRAWN_HOLDER, DRAWN_WORDMARK, PUBLIC_FOOTER } from "../fixtures/pages/public";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  revalidateExperience,
  serveE2eMedia,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearPublicPages,
  contentFields,
  bottomRowDrawnBand,
  footerParts,
  saveFooter,
  savePage,
  seedPublicPages,
  setContactLink,
  setSectionVisible,
  stripeBoxMasks,
} from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The site footer (PGS-022, PGS-060..PGS-067) against the production server on the test branch: the Figma rows at
 * the four widths (strict and pixel layers) with the public fixture (`e2e/fixtures/pages/public.ts`), and the data,
 * accessibility and layout rules once at 1440 (390 for the mobile rules). Seeding runs after each test's width check.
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
const only = (info: TestInfo, w: Width) => test.skip(widthOf(info) !== w, `rule checked at ${w}`);
const light: E2eTheme = { mode: "light", accent: "green" };
// The measured maximum gap between Chrome's Nav Link width and Figma's rounded text box (docs/testing.md).
const NAV_LINK_WIDTH_TOLERANCE = 1;
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };

test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

test.beforeEach(() => {
  test.skip(!!notReady, notReady);
});

// The API's per-client budget (120 requests a minute) does not allow a full seed per test: tests that change the
// data mark the fixture dirty, and the next test seeds again.
let dirty = true;
async function fresh() {
  if (!dirty) return;
  await seedPublicPages(fx!);
  dirty = false;
}
/** Marks the fixture changed by this test (the next test seeds again). */
const changes = () => {
  dirty = true;
};

async function open(page: Page, path = "/") {
  await serveE2eMedia(page);
  const res = await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  return res;
}

/** Re-reads `path` until `check` passes (the cached page follows a save within a few requests). */
async function eventually(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await check();
  }).toPass({ timeout: 30_000 });
}

async function strictFooter(page: Page, w: Width, theme: E2eTheme) {
  if (theme.mode !== "light" || theme.accent !== "green")
    await setPageTheme(page, theme.mode, theme.accent);
  const f = siteFooterFigma(w);
  const b = footerBottomFigma(w);
  const p = footerParts(page);
  await expectMatchesFigma(p.inner, f.footerInner, theme);
  await expectMatchesFigma(p.wordmark, f.wordmark, theme);
  for (const line of await p.lines.all()) await expectMatchesFigma(line, f.wordmarkLine, theme);
  await expectMatchesFigma(p.nav, f.nav, theme);
  await expectMatchesFigma(p.menu, f.menu, theme);
  for (const link of await p.links.all()) {
    const label = (await link.textContent())!;
    await expectMatchesFigma(link, f.navLink, theme);
    // Chrome sets these Manrope labels up to about 1px narrower than Figma (as the navbar buttons, PRO-048); the
    // padding is asserted exactly above, so the width differs by the text advance only.
    // "About" is undrawn (OD-224): the Nav Link look only.
    if (!(label in NAV_LINK_WIDTHS)) continue;
    const box = (await link.boundingBox())!;
    expect(Math.abs(box.width - NAV_LINK_WIDTHS[label]!), `${label} width`).toBeLessThanOrEqual(
      NAV_LINK_WIDTH_TOLERANCE,
    );
  }
  await expectMatchesFigma(p.bottomRow, b.bottomRow, theme);
  await expectMatchesFigma(p.bottomInner, b.bottomInner, theme);
  await expectMatchesFigma(p.bar, b.bar, theme);
  await expectMatchesFigma(p.copyright, b.copyright, theme);
  for (const link of await p.legal.all()) await expectMatchesFigma(link, b.legalLink, theme);
  for (const sep of await p.separators.all()) await expectMatchesFigma(sep, b.separator, theme);
  await expectMatchesFigma(p.backToTop, b.backToTop, theme);
}

/** Positions inside the drawn rows (metadata): line tops, the menu, the copyright and the legal row. */
async function expectFooterOffsets(page: Page, w: Width) {
  const p = footerParts(page);
  const wordmark = (await p.wordmark.boundingBox())!;
  const lines = await Promise.all((await p.lines.all()).map((l) => l.boundingBox()));
  const pad = w === 390 ? { x: 20, y: 40 } : { x: 32, y: 56 };
  const lineHeight = siteFooterFigma(w).wordmarkLine.height;
  lines.forEach((box, i) => {
    expect(box!.x - wordmark.x, `line ${i} x`).toBeCloseTo(pad.x, 0);
    expect(box!.y - wordmark.y, `line ${i} y`).toBeCloseTo(pad.y + i * lineHeight, 0);
  });
  const nav = (await p.nav.boundingBox())!;
  const menu = (await p.menu.boundingBox())!;
  expect(menu.x - nav.x).toBeCloseTo(w === 390 ? 8 : 20, 0);
  expect(nav.y - wordmark.y).toBeCloseTo(siteFooterFigma(w).wordmark.height, 0);
  const bar = (await p.bar.boundingBox())!;
  const copyright = (await p.copyright.boundingBox())!;
  const at = barOffsets(w);
  expect([copyright.x - bar.x, copyright.y - bar.y]).toEqual([at.copyright.x, at.copyright.y]);
  const first = (await p.legal.first().boundingBox())!;
  const back = (await p.backToTop.boundingBox())!;
  expect(first.y - bar.y).toBeCloseTo(at.legal.y, 0);
  if (w !== 390) {
    // Right-aligned at the bar padding: Back to top ends 32 from the column's content edge.
    expect(back.x + back.width - bar.x).toBeCloseTo(contentOf(w) - 32, 0);
  } else {
    expect(first.x - bar.x).toBeCloseTo(at.legal.x, 0);
  }
}

test("[PGS-060] the footer rows match Figma at each width (strict layer, Light)", async ({
  page,
}, info) => {
  await fresh();
  await open(page, "/");
  const w = widthOf(info);
  await strictFooter(page, w, light);
  await expectFooterOffsets(page, w);
});

test("[PGS-060] the footer rows pass the strict layer in Dark (2062:46856, 2062:48871) and the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "Dark and violet at 1440 and 390");
  await fresh();
  await open(page, "/");
  await strictFooter(page, w, dark);
  await strictFooter(page, w, violet);
});

test("[PGS-061] the wordmark matches the Figma pixels (the gradient lines fall under the helper's text mask; box and fill compared)", async ({
  page,
}) => {
  await fresh();
  await open(page, "/");
  await expectScreenshotMatchesFigma(footerParts(page).wordmark, "pages-footer-wordmark");
});

test("[PGS-065] the bottom row matches the Figma pixels at 1920, 1440 and 768", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w === 390, "390 differs on purpose (OD-217): strict layer only, docs/testing.md");
  await fresh();
  await open(page, "/");
  await expectScreenshotMatchesFigma(footerParts(page).bottomRow, "pages-footer-bottom", {
    maskElements: [
      ...(await stripeBoxMasks(page)),
      // The 1x12 separators sit after Geist Mono labels Chrome sets 0.8px narrower than Figma's rounded text boxes,
      // so they land a pixel apart; their size, fill and order are checked by the strict layer.
      ...(await footerParts(page).separators.all()),
    ],
    // The 12px arrow-up-01 (Figma snaps the 1.5px stroke to whole pixels; Chrome anti-aliases it).
    iconBudget: 16,
  });
});

test("[PGS-060] the footer rows match Figma on /privacy at each width (strict layer, Light)", async ({
  page,
}, info) => {
  await fresh();
  await open(page, "/privacy");
  const w = widthOf(info);
  await strictFooter(page, w, light);
  await expectFooterOffsets(page, w);
});

test("[PGS-060] the 390 bottom row matches the Figma pixels above the drawn overlap (OD-217)", async ({
  page,
}, info) => {
  only(info, 390);
  await fresh();
  await open(page, "/");
  const { band, overlap } = await bottomRowDrawnBand(page);
  await expectScreenshotMatchesFigma(band, "pages-footer-bottom", {
    // The band is an empty box over the row, so the copyright is masked by name (the helper masks only the target's
    // own text); the legal row below y 41 is the OD-217 difference.
    maskElements: [footerParts(page).copyright, overlap],
  });
});

test("[PGS-060] the footer matches the Dark Figma pixels (2062:46856 at 1920, 2062:48871 at 390)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1920 && w !== 390, "Dark footer frames are drawn at 1920 and 390");
  await fresh();
  await open(page, "/");
  await setPageTheme(page, "dark", "green");
  await expectScreenshotMatchesFigma(footerParts(page).wordmark, "pages-footer-wordmark-dark");
  if (w === 1920) {
    await expectScreenshotMatchesFigma(footerParts(page).bottomRow, "pages-footer-bottom-dark", {
      maskElements: [
        ...(await stripeBoxMasks(page)),
        ...(await footerParts(page).separators.all()),
      ],
      iconBudget: 16,
    });
  } else {
    const { band, overlap } = await bottomRowDrawnBand(page);
    await expectScreenshotMatchesFigma(band, "pages-footer-bottom-dark", {
      maskElements: [footerParts(page).copyright, overlap],
    });
  }
});

test("[PGS-110] in forced colors every footer link shows a 2px focus outline", async ({
  browser,
}, info) => {
  only(info, 1440);
  await fresh();
  const context = await browser.newContext({
    forcedColors: "active",
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await open(page, `${prodOrigin}/privacy`);
  const links = [
    page.locator('[data-slot="page-home-link"]'),
    ...(await footerParts(page).links.all()),
    ...(await footerParts(page).legal.all()),
    footerParts(page).backToTop,
  ];
  for (const link of links) {
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const outline = await link.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        focused: el.matches(":focus-visible"),
        style: s.outlineStyle,
        width: s.outlineWidth,
      };
    });
    expect(outline.focused, `${await link.textContent()} focus-visible`).toBe(true);
    expect(outline.style, `${await link.textContent()}`).not.toBe("none");
    expect(Number.parseFloat(outline.width)).toBeGreaterThanOrEqual(2);
  }
  await context.close();
});

test("[PGS-060] exactly one footer and one divider before it on /, /experience, a project page, /about, /privacy and a 404; none in the admin", async ({
  page,
  browser,
}, info) => {
  only(info, 1440);
  await fresh();
  const projects = (await (await fx!.api.get(`${prodOrigin}/api/admin/projects`)).json()) as {
    items: { slug: string }[];
  };
  for (const path of [
    "/",
    "/experience",
    `/projects/${projects.items[0]!.slug}`,
    "/about",
    "/privacy",
    "/nope-footer",
  ]) {
    await open(page, path);
    const p = footerParts(page);
    await expect(p.footer, path).toHaveCount(1);
    await expect(page.locator("footer"), path).toHaveCount(1);
    await expect(p.divider, path).toHaveCount(1);
    await expect(page.locator('[data-slot*="divider"]').last(), path).toHaveAttribute(
      "data-slot",
      "site-footer-divider",
    );
    // The divider sits right above the footer row, the last rows of the page.
    const divider = (await p.divider.boundingBox())!;
    const row = (await page.locator('[data-slot="site-footer-row"]').boundingBox())!;
    expect(row.y, path).toBeCloseTo(divider.y + 24, 0);
  }
  const admin = await browser.newContext({ storageState: await fx!.api.storageState() });
  const adminPage = await admin.newPage();
  await adminPage.goto(`${prodOrigin}/admin`);
  await expect(adminPage.getByRole("contentinfo")).toHaveCount(0);
  await expect(adminPage.locator('[data-slot="site-footer"]')).toHaveCount(0);
  await admin.close();
});

test("[PGS-061] the wordmark lines come from the name, then the override, then the site title, read once", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page, "/");
  const p = footerParts(page);
  await expect(p.lines).toHaveText([...DRAWN_WORDMARK]);
  await expect(p.wordmark.locator('[aria-hidden="true"]')).toHaveCount(1);
  await expect(p.wordmark.locator(".sr-only")).toHaveText("Alex Rivera");
  // The wordmark is read once: its accessible text is the full name, not the two lines again.
  const snapshot = await p.wordmark.ariaSnapshot();
  expect(snapshot.match(/Alex/g)?.length ?? 0).toBe(1);
  expect(snapshot).toContain("Alex Rivera");

  await saveFooter(fx!.api, { ...PUBLIC_FOOTER, wordmark: "Ada\nLovelace" });
  await eventually(page, "/", async () => {
    await expect(p.lines).toHaveText(["Ada", "Lovelace"]);
  });
  // Without a published profile the site title is used (first word on line one).
  await saveFooter(fx!.api, PUBLIC_FOOTER);
  const [settings] = await fx!.db.select({ title: siteSettings.title }).from(siteSettings);
  await fx!.db.delete(profile);
  await revalidateExperience(fx!.api);
  const words = settings!.title.trim().split(/\s+/);
  await eventually(page, "/nope-wordmark", async () => {
    await expect(p.lines).toHaveText(
      words.length > 1 ? [words[0]!, words.slice(1).join(" ")] : [words[0]!],
    );
  });
});

test("[PGS-061] a long one-line name scales down inside the 390 column and is never cut", async ({
  page,
}, info) => {
  only(info, 390);
  await fresh();
  changes();
  await saveFooter(fx!.api, { ...PUBLIC_FOOTER, wordmark: "Wolfeschlegelsteinhausen" });
  await serveE2eMedia(page);
  await eventually(page, "/", async () => {
    await expect(footerParts(page).lines).toHaveText(["Wolfeschlegelsteinhausen"]);
  });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const line = footerParts(page).lines.first();
    const metrics = await line.evaluate((el) => ({
      scroll: el.scrollWidth,
      right: el.getBoundingClientRect().right,
      size: Number.parseFloat(getComputedStyle(el).fontSize),
      lines: Math.round(
        el.getBoundingClientRect().height /
          (Number.parseFloat(getComputedStyle(el).fontSize) * 0.88),
      ),
    }));
    expect(metrics.right, `${width}: inside the 20px padding`).toBeLessThanOrEqual(
      width - 20 + 0.5,
    );
    expect(metrics.size, `${width}: scaled below the drawn 77px`).toBeLessThan(77);
    expect(metrics.lines, `${width}: one line`).toBe(1);
  }
});

test("[PGS-062] the footer menu lists the rendered sections as the home navbar does, on every page", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  await open(page, "/");
  const navbar = page.locator('[data-slot="sticky-navbar-links"] a');
  const footerLabels = await footerParts(page).links.allTextContents();
  // The rendered sections, then About while the About page is public (OD-224).
  expect(footerLabels).toEqual(["Experience", "Projects", "Stack", "Education", "About"]);
  // The same sections as the home navbar (PGS-063): both come from getRenderedSections().
  expect(await navbar.allTextContents()).toEqual(footerLabels.slice(0, -1));
  const hrefs = await footerParts(page).links.evaluateAll((links) =>
    links.map((l) => l.getAttribute("href")),
  );
  expect(hrefs).toEqual(["/#experience", "/#projects", "/#stack", "/#education", "/about"]);
  // Every presence provider is loaded on a non-home page and on the 404 too.
  for (const path of ["/experience", "/nope-menu"]) {
    await open(page, path);
    await expect(footerParts(page).links, path).toHaveText(footerLabels);
  }
});

test("[PGS-062] hiding a section removes it from the navbar and the footer menu after revalidation", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page, "/");
  await expect(footerParts(page).links).toHaveText([
    "Experience",
    "Projects",
    "Stack",
    "Education",
    "About",
  ]);
  await setSectionVisible(fx!.api, "projects", false);
  await eventually(page, "/", async () => {
    await expect(footerParts(page).links).toHaveText(["Experience", "Stack", "Education", "About"]);
    await expect(page.locator('[data-slot="sticky-navbar-links"] a')).toHaveText([
      "Experience",
      "Stack",
      "Education",
    ]);
    await expect(page.locator("#projects")).toHaveCount(0);
  });
  await open(page, "/experience");
  await expect(footerParts(page).links).toHaveText(["Experience", "Stack", "Education", "About"]);
  await setSectionVisible(fx!.api, "projects", true);
});

test("[PGS-064] without a contact link provider the footer has no Contact item", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  await open(page, "/");
  await expect(footerParts(page).links.filter({ hasText: "Contact" })).toHaveCount(0);
});

test("[MSG-042] [MSG-043] [PGS-062] [PGS-064] [PGS-071] [PGS-081] Contact follows the contact link: the page, else the home section, else none", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  const contactItems = () => footerParts(page).links.filter({ hasText: "Contact" });
  // The Contact page is public: the footer ends with one Contact to /contact; the 404 and About "Contact me" too.
  await setContactLink(fx!.api, "page");
  await eventually(page, "/", async () => {
    await expect(footerParts(page).links).toHaveText([
      "Experience",
      "Projects",
      "Stack",
      "Education",
      "About",
      "Contact",
    ]);
  });
  await expect(contactItems()).toHaveAttribute("href", "/contact");
  // The home navbar lists the same sections without Contact (its own Contact Me button, MSG-043).
  await expect(page.locator('[data-slot="sticky-navbar-links"] a')).toHaveText([
    "Experience",
    "Projects",
    "Stack",
    "Education",
  ]);
  // `exact`: the navbar's "Contact Me" button (MSG-043) is a second link with the same letters.
  const contactMe = () => page.getByRole("link", { name: "Contact me", exact: true });
  await eventually(page, "/nope-contact", async () => {
    await expect(contactMe()).toHaveAttribute("href", "/contact");
    await expect(contactItems()).toHaveCount(1);
  });
  await eventually(page, "/about", async () => {
    await expect(contactMe()).toHaveAttribute("href", "/contact");
  });
  // MSG-043: the navbar's Contact Me follows the same link on the other public pages (About, the Blog list).
  for (const path of ["/about", "/blog"]) {
    await eventually(page, path, async () => {
      await expect(
        page
          .locator('[data-slot="home-top-bar-actions"]')
          .getByRole("link", { name: "Contact Me", exact: true }),
      ).toHaveAttribute("href", "/contact");
    });
  }
  // Only the home Let's Talk section renders: Contact points at it, still once and last.
  await setContactLink(fx!.api, "section");
  await eventually(page, "/experience", async () => {
    await expect(contactItems()).toHaveCount(1);
    await expect(contactItems()).toHaveAttribute("href", "/#contact");
    await expect(footerParts(page).links.last()).toHaveText("Contact");
  });
  // Neither: no Contact item and no "Contact me".
  await setContactLink(fx!.api, "none");
  await eventually(page, "/nope-contact-2", async () => {
    await expect(contactItems()).toHaveCount(0);
    await expect(page.getByRole("link", { name: /contact me/i })).toHaveCount(0);
  });
});

test("[PGS-065] the copyright, legal links, separators and License new-tab semantics follow the data", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page, "/");
  const p = footerParts(page);
  const year = new Date().getUTCFullYear();
  await expect(p.copyright).toHaveText(`© ${year} ${DRAWN_HOLDER}.`);
  await expect(p.legal).toHaveText(["License (opens in a new tab)", "Privacy Policy", "Terms"]);
  await expect(p.separators).toHaveCount(2);
  const license = p.legal.first();
  await expect(license).toHaveAttribute("href", PUBLIC_FOOTER.licenseUrl);
  await expect(license).toHaveAttribute("target", "_blank");
  await expect(license).toHaveAttribute("rel", "noopener noreferrer");
  await expect(p.legal.nth(1)).toHaveAttribute("href", "/privacy");
  await expect(p.legal.nth(2)).toHaveAttribute("href", "/terms");

  // No License, Terms hidden: one link, no separator; a copyright override.
  await saveFooter(fx!.api, {
    ...PUBLIC_FOOTER,
    licenseUrl: null,
    copyrightHolder: "Rivera Studio.",
  });
  await savePage(fx!.api, "terms", (pg) => ({ ...contentFields(pg), visible: false }));
  await eventually(page, "/", async () => {
    await expect(p.legal).toHaveText(["Privacy Policy"]);
    await expect(p.separators).toHaveCount(0);
    await expect(p.copyright).toHaveText(`© ${year} Rivera Studio.`);
  });
  // No legal link at all: the bar keeps the copyright and Back to top.
  await savePage(fx!.api, "privacy", (pg) => ({ ...contentFields(pg), visible: false }));
  await eventually(page, "/", async () => {
    await expect(page.getByRole("navigation", { name: "Legal" })).toHaveCount(0);
    await expect(p.copyright).toBeVisible();
    await expect(p.backToTop).toBeVisible();
  });
  await strictFooter(page, 1440, light);
});

test("[PGS-066] Back to top scrolls to the top and focuses the top target", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  await open(page, "/");
  await footerParts(page).backToTop.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await footerParts(page).backToTop.click();
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBe(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("top");
});

test("[PGS-066] Back to top jumps at once under reduced motion", async ({ browser }, info) => {
  only(info, 1440);
  await fresh();
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await open(page, `${prodOrigin}/`);
  await footerParts(page).backToTop.scrollIntoViewIfNeeded();
  await footerParts(page).backToTop.click();
  // Instant: already at the top on the next frame.
  const y = await page.evaluate(
    () => new Promise<number>((resolve) => requestAnimationFrame(() => resolve(window.scrollY))),
  );
  expect(y).toBe(0);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("top");
  await context.close();
});

/** The edge midpoints of a 24px-high band around the element's centre hit the element (WCAG 2.5.8). */
async function expectHit24(page: Page, locator: ReturnType<Page["locator"]>) {
  // Centred in the viewport first: a probe point outside the viewport hits nothing.
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const misses = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [cy - 11.5, cy + 11.5]
      .map((y) => ({ y, hit: document.elementFromPoint(cx, y) }))
      .filter(({ hit }) => !hit || (hit !== el && !el.contains(hit)))
      .map(({ y, hit }) => `${y - cy}: ${hit?.outerHTML.slice(0, 60) ?? "nothing"}`);
  });
  expect(misses, `${locator} has a 24px hit area`).toEqual([]);
}

test("[PGS-067] at 390 and 320 the bottom bar stacks, wraps without overflow and keeps 24px hit areas", async ({
  page,
}, info) => {
  only(info, 390);
  await fresh();
  await open(page, "/");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const p = footerParts(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width}: no horizontal overflow`).toBe(0);
    const copyright = (await p.copyright.boundingBox())!;
    const first = (await p.legal.first().boundingBox())!;
    expect(first.y - (copyright.y + copyright.height), `${width}: gap 8`).toBeCloseTo(8, 0);
    const bar = (await p.bar.boundingBox())!;
    const back = (await p.backToTop.boundingBox())!;
    expect(back.y + back.height + 24, `${width}: padding 24 below`).toBeCloseTo(
      bar.y + bar.height,
      0,
    );
    for (const link of [...(await p.legal.all()), p.backToTop]) {
      const box = (await link.boundingBox())!;
      expect(box.x + box.width, `${width}: inside the bar`).toBeLessThanOrEqual(width - 20 + 0.5);
      await expectHit24(page, link);
    }
  }
  // 390: the drawn values (OD-217's height).
  await page.setViewportSize({ width: 390, height: 844 });
  const b = footerBottomFigma(390);
  await expectMatchesFigma(footerParts(page).bar, b.bar, light);
});

test("[PGS-022] the rendered footer equals GET /api/footer", async ({ page }, info) => {
  only(info, 1440);
  await fresh();
  changes();
  // A hidden Terms page in the fixture: neither the page nor the API lists it.
  await savePage(fx!.api, "terms", (pg) => ({ ...contentFields(pg), visible: false }));
  await serveE2eMedia(page);
  await eventually(page, "/", async () => {
    await expect(footerParts(page).legal).toHaveText([
      "License (opens in a new tab)",
      "Privacy Policy",
    ]);
  });
  const api = (await (await page.request.get(`${prodOrigin}/api/footer`)).json()) as {
    wordmark: string[];
    links: { label: string; href: string }[];
    copyright: string;
    legal: { label: string; href: string }[];
  };
  const p = footerParts(page);
  expect(await p.lines.allTextContents()).toEqual(api.wordmark);
  expect(await p.links.allTextContents()).toEqual(api.links.map((l) => l.label));
  expect(await p.links.evaluateAll((ls) => ls.map((l) => l.getAttribute("href")))).toEqual(
    api.links.map((l) => l.href),
  );
  expect(await p.copyright.textContent()).toBe(api.copyright);
  const legal = await p.legal.evaluateAll((ls) =>
    ls.map((l) => ({
      label: (l.firstChild?.textContent ?? "").trim(),
      href: l.getAttribute("href"),
    })),
  );
  expect(legal).toEqual(api.legal.map((l) => ({ label: l.label, href: l.href })));
});
