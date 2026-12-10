import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import { expect, test, type Page } from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp } from "../../src/features/auth/testing/owner";
import { createDb } from "../../src/server/db/client";
import {
  blogPost,
  blogPostSlugRedirect,
  education,
  profile,
  project,
  projectSlugRedirect,
  techStackGroups,
  testimonials,
  user,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_PROFILE, seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import type { E2eTheme } from "../support/theme";
import {
  heroFigma1440,
  heroFigma390,
  heroOffsets1440,
  heroOffsets390,
} from "../../src/features/profile/components/hero-section.figma";
import {
  homeTopBarFigma390,
  homeTopBarFigma768,
  homeTopBarFigmaDesktop,
  homeTopBarOffsets,
} from "../../src/features/profile/components/home-top-bar.figma";
import { clearGithubState } from "../support/github-fixture";

// Five icons (20px location-01, four 22px socials): Figma snaps their 1.5px strokes to whole pixels, Chrome
// anti-aliases them. Measured 304 (1440) and 245 (390) outside the arcs; 8 + 5 x 60 = 308. See docs/testing.md.
const HERO_ICON_BUDGET = 60;

const testUrl = e2eTestDatabaseUrl();

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({ playwright }) => {
  const notReady = await testDbNotReadyReason(testUrl);
  test.skip(Boolean(notReady), `needs prepared test DB: ${notReady}`);
  const { db, pool } = createDb(testUrl!);
  try {
    await seed(db);
    // Start from the sample exactly (another spec may have edited the profile row).
    await db.delete(profile);
    // The default seed publishes no identity; the hero needs the fictional sample profile.
    await seedSample(db);
    // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
    await clearGithubState(db);
    // The sample education entry and projects (re-inserted when another spec left the tables empty) would add their
    // sections after Experience: this spec expects Experience only.
    await db.delete(education);
    await db.delete(projectSlugRedirect);
    await db.delete(project);
    // The sample tech stack would add a Tech Stack section: this spec expects Experience only.
    await db.delete(techStackGroups);
    // The sample testimonials would add a Testimonials section: this spec expects Experience only.
    await db.delete(testimonials);
    // The sample blog posts would add a Blog section (integration, 2026-12-08): this spec expects Experience only.
    await db.delete(blogPostSlugRedirect);
    await db.delete(blogPost);
    // `/` is prerendered at build time from whatever the branch held then: publish through the admin API so the
    // profile cache tag is revalidated and `/` shows the seeded profile.
    const auth = createAuth({
      db,
      secret: e2eAuthSecret,
      baseURL: prodOrigin,
      trustedOrigins: [prodOrigin],
      production: false,
    });
    const owner = await createTestOwner(auth);
    const api = await playwright.request.newContext();
    try {
      const [a, b] = randomBytes(2);
      const headers = { origin: prodOrigin, "x-forwarded-for": `10.98.${a! % 250}.${b! % 250}` };
      await api.post(`${prodOrigin}/api/auth/sign-in/email`, {
        headers,
        data: { email: owner.email, password: owner.password },
      });
      await api.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
        headers,
        data: { code: totp(owner.secret) },
      });
      const state = await (await api.get(`${prodOrigin}/api/admin/profile`, { headers })).json();
      // Open to work: the status badge of the Figma frames renders (its company variant needs Experience).
      const published = await api.post(`${prodOrigin}/api/admin/profile/publish`, {
        headers,
        data: { version: state.version, profile: { ...state.editing, openToWork: true } },
      });
      expect(published.status()).toBe(200);
      // Revalidate the education and projects tags after the rows were removed (saving the empty order does).
      for (const path of ["education", "projects"]) {
        const list = await (await api.get(`${prodOrigin}/api/admin/${path}`, { headers })).json();
        const reordered = await api.put(`${prodOrigin}/api/admin/${path}/order`, {
          headers,
          data: { ids: [], version: list.orderVersion },
        });
        expect(reordered.status(), `PUT /api/admin/${path}/order`).toBe(200);
      }
      // And the tech-stack tag after the groups were removed (saving the group order does, TEC-065).
      const stack = await (await api.get(`${prodOrigin}/api/admin/tech-stack`, { headers })).json();
      const stackOrder = await api.put(`${prodOrigin}/api/admin/tech-stack/groups/order`, {
        headers,
        data: {
          ids: (stack.groups as { id: string }[]).map((g) => g.id),
          version: stack.groupsVersion,
        },
      });
      expect(stackOrder.status(), "PUT /api/admin/tech-stack/groups/order").toBe(200);
      // And the testimonials tag after the rows were removed (saving the order does, TST-064).
      const quotes = await (
        await api.get(`${prodOrigin}/api/admin/testimonials`, { headers })
      ).json();
      const quotesOrder = await api.put(`${prodOrigin}/api/admin/testimonials/order`, {
        headers,
        data: { ids: [], version: quotes.orderVersion },
      });
      expect(quotesOrder.status(), "PUT /api/admin/testimonials/order").toBe(200);
      // The contact link and the home Let's Talk on (integration, 2026-12-08): another spec (the Pages fixture) may have
      // switched them off; written through the API so the `contact` and `homepage-layout` tags are revalidated.
      const contact = await (
        await api.get(`${prodOrigin}/api/admin/contact-settings`, { headers })
      ).json();
      const contactSave = await api.put(`${prodOrigin}/api/admin/contact-settings`, {
        headers,
        data: {
          settings: { pageVisible: true, formEnabled: true },
          version: contact.settings.version,
        },
      });
      expect(contactSave.status(), "PUT /api/admin/contact-settings").toBe(200);
      const layout = await (await api.get(`${prodOrigin}/api/admin/sections`, { headers })).json();
      const layoutSave = await api.put(`${prodOrigin}/api/admin/sections`, {
        headers,
        data: {
          sections: (layout.sections as { type: string; visible: boolean }[]).map((s) =>
            s.type === "contact" ? { ...s, visible: true } : s,
          ),
          version: layout.version,
        },
      });
      expect(layoutSave.status(), "PUT /api/admin/sections").toBe(200);
      // And the public blog reads after the posts were removed: they are tagged `site-settings` too, which any settings
      // save revalidates (a never-public post's delete revalidates nothing, BLG-007).
      const settings = await (
        await api.get(`${prodOrigin}/api/admin/settings`, { headers })
      ).json();
      const settingsSave = await api.patch(`${prodOrigin}/api/admin/settings`, {
        headers,
        data: {
          version: settings.version,
          seo: { structuredDataEnabled: settings.seo.structuredDataEnabled },
        },
      });
      expect(settingsSave.status(), "PATCH /api/admin/settings").toBe(200);
    } finally {
      await api.dispose();
      await db.delete(user).where(eq(user.id, owner.id));
    }
  } finally {
    await pool.end();
  }
});

type Offset = { x: number; y: number };

const profileSection = (page: Page) => page.locator('[data-slot="hero-profile"]');
const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`).first();

/** The element's top-left corner relative to the profile section's (Figma x / y inside `Profile section`). */
const offsetTargets: Record<string, string> = {
  avatar: '[data-slot="hero-avatar"]',
  nameRow: '[data-slot="hero-name-row"]',
  socials: '[data-slot="hero-socials"]',
  roleLocation: '[data-slot="hero-role-location"]',
  location: '[data-slot="hero-location"]',
  locationIcon: '[data-slot="hero-location"] svg',
  tagline: '[data-slot="hero-tagline"]',
  bio: '[data-slot="hero-bio"]',
  ctas: '[data-slot="hero-ctas"]',
};

async function expectOffset(page: Page, name: string, expected: Offset) {
  const [box, origin] = await Promise.all([
    page.locator(offsetTargets[name]!).first().boundingBox(),
    profileSection(page).boundingBox(),
  ]);
  expect(box, `${name} visible`).not.toBeNull();
  expect(Math.abs(box!.x - origin!.x - expected.x), `${name} x`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(box!.y - origin!.y - expected.y), `${name} y`).toBeLessThanOrEqual(0.5);
}

const light: E2eTheme = { mode: "light", accent: "green" };

test("[PRO-040] 1440 hero matches Figma 2019:923 (boxes, offsets, fonts, colours)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "1440 frame");
  await page.goto(`${prodOrigin}/`);
  const f = heroFigma1440;
  await expectMatchesFigma(slot(page, "hero-inner"), f.inner, light);
  await expectMatchesFigma(slot(page, "hero-cover"), f.cover, light);
  await expectMatchesFigma(profileSection(page), f.profile, light);
  await expectMatchesFigma(slot(page, "hero-avatar"), f.avatar, light);
  await expectMatchesFigma(slot(page, "hero-name-row"), f.nameRow, light);
  await expectMatchesFigma(slot(page, "hero-identity"), f.identity, light);
  await expectMatchesFigma(slot(page, "profile-status-pill"), f.statusPill, light);
  await expectMatchesFigma(slot(page, "profile-status-dot"), f.statusDot, light);
  // Halo/success: 3px spread of #22C55E at 30%.
  const halo = await slot(page, "profile-status-dot").evaluate(
    (el) => getComputedStyle(el).boxShadow,
  );
  expect(halo).toMatch(
    /(rgba\(34, 197, 94, 0\.3\)|color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\)) 0px 0px 0px 3px$/,
  );
  await expectMatchesFigma(slot(page, "hero-name"), f.name, light);
  await expectMatchesFigma(slot(page, "hero-role-location"), f.roleLocation, light);
  await expectMatchesFigma(slot(page, "hero-role"), f.role, light);
  await expectMatchesFigma(slot(page, "hero-role-dot"), f.roleDot, light);
  await expectMatchesFigma(slot(page, "hero-location"), f.location, light);
  await expectMatchesFigma(slot(page, "hero-location").locator("svg"), f.locationIcon, light);
  await expectMatchesFigma(slot(page, "hero-socials"), f.socials, light);
  const socials = slot(page, "hero-socials").locator("a");
  await expect(socials).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expectMatchesFigma(socials.nth(i), f.social, light);
    await expectMatchesFigma(socials.nth(i).locator("svg"), f.socialIcon, light);
  }
  await expectMatchesFigma(slot(page, "hero-tagline"), f.tagline, light);
  await expectMatchesFigma(slot(page, "hero-bio"), f.bio, light);
  await expectMatchesFigma(slot(page, "hero-ctas"), f.ctas, light);
  for (const [name, offset] of Object.entries(heroOffsets1440))
    await expectOffset(page, name, offset);
});

test("[PRO-040] 1440 hatch stripes flank the column (Figma 2019:909: x 244 and 1168, 28 wide)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "1440 frame");
  await page.goto(`${prodOrigin}/`);
  for (const [side, x] of [
    ["left", 244],
    ["right", 1168],
  ] as const) {
    const box = (await slot(page, `page-stripe-${side}`).boundingBox())!;
    expect([Math.round(box.x), Math.round(box.width)]).toEqual([x, 28]);
  }
});

test("[PRO-040] 390 hero matches Figma 65:688 (stacked name row, no dot, location on its own line)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-390", "390 frame");
  await page.goto(`${prodOrigin}/`);
  const f = heroFigma390;
  await expectMatchesFigma(slot(page, "hero-cover"), f.cover, light);
  await expectMatchesFigma(profileSection(page), f.profile, light);
  await expectMatchesFigma(slot(page, "hero-avatar"), f.avatar, light);
  await expectMatchesFigma(slot(page, "hero-name-row"), f.nameRow, light);
  await expectMatchesFigma(slot(page, "hero-identity"), f.identity, light);
  await expectMatchesFigma(slot(page, "hero-name"), f.name, light);
  await expectMatchesFigma(slot(page, "hero-role-location"), f.roleLocation, light);
  await expectMatchesFigma(slot(page, "hero-role"), f.role, light);
  await expect(slot(page, "hero-role-dot")).toBeHidden();
  await expectMatchesFigma(slot(page, "hero-location"), f.location, light);
  await expectMatchesFigma(slot(page, "hero-location").locator("svg"), f.locationIcon, light);
  await expectMatchesFigma(slot(page, "hero-socials"), f.socials, light);
  await expectMatchesFigma(slot(page, "hero-tagline"), f.tagline, light);
  await expectMatchesFigma(slot(page, "hero-bio"), f.bio, light);
  await expectMatchesFigma(slot(page, "hero-ctas"), f.ctas, light);
  for (const [name, offset] of Object.entries(heroOffsets390))
    await expectOffset(page, name, offset);
});

test("[PRO-040] hero name row matches the Figma pixels outside text (1440 2019:1843, 390 65:1608)", async ({
  page,
}, testInfo) => {
  const name = { "desktop-1440": "hero-name-row", "mobile-390": "hero-name-row" }[
    testInfo.project.name as "desktop-1440" | "mobile-390"
  ];
  test.skip(!name, "1440 and 390 frames");
  await page.goto(`${prodOrigin}/`);
  // The badge text differs from Figma's sample ("Currently at Kestrel Labs" needs the Experience slice, so the e2e
  // profile is open to work): the pill is given the sample's 179px width so its fill, border and dot are compared
  // in place (text is masked anyway; padding, gap and font are asserted by the strict layer).
  await slot(page, "profile-status-pill").evaluate((el) => {
    (el as HTMLElement).style.width = "179px";
  });
  await expectScreenshotMatchesFigma(slot(page, "hero-name-row"), name!, {
    // location-01 20px + four 22px social icons.
    iconBudget: HERO_ICON_BUDGET,
  });
});

test("[PRO-041] [PRO-045] public / hero has no horizontal overflow and passes axe", async ({
  page,
}) => {
  const res = await page.goto(`${prodOrigin}/`);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations).toEqual([]);
});

test("[PRO-044] meta description falls back to the published hero bio", async ({ page }) => {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    SAMPLE_PROFILE.bio,
  );
});

test("[PRO-047] the navbar is hidden while the hero is in view and appears after it scrolls away", async ({
  page,
}, testInfo) => {
  await page.goto(`${prodOrigin}/`);
  const bar = slot(page, "home-navbar");
  await expect(bar).toHaveAttribute("data-revealed", "false");
  await expect(bar).toBeHidden();
  // Only the hero exists on the page so far: make room below it to scroll it out of view.
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.height = "3000px";
    document.querySelector("main")!.append(spacer);
  });
  // The static top row (PRO-048) sits above the hero: scroll past the hero's bottom edge, not its height.
  await page.evaluate(() => {
    const hero = document.getElementById("hero")!;
    window.scrollTo(0, hero.getBoundingClientRect().bottom + window.scrollY + 50);
  });
  await expect(bar).toHaveAttribute("data-revealed", "true");
  const mobile = testInfo.project.name === "mobile-390";
  const visibleBar = bar.locator(
    mobile ? '[data-slot="mobile-navbar"]' : '[data-slot="sticky-navbar"]',
  );
  await expect(visibleBar).toBeVisible();
  await expect(visibleBar.locator('[data-slot="navbar-name"]')).toHaveText("Alex R.");
  // The bar slides in (reveal transition): wait for it to settle before reading its box.
  await expect.poll(async () => (await visibleBar.boundingBox())!.y).toBe(0);
  expect((await visibleBar.boundingBox())!.height).toBe(56);
  // The sample seed publishes three shown roles and the sample contact content: Experience and Let's Talk follow the
  // hero (EXP-060, MSG-070), and the navbar links only Experience (the contact section is `inNav: false`, MSG-043).
  expect(await page.locator("main > section").evaluateAll((els) => els.map((el) => el.id))).toEqual(
    ["hero", "experience", "contact"],
  );
  if (!mobile)
    expect(
      await bar
        .locator('[data-slot="sticky-navbar-links"] a')
        .evaluateAll((els) => els.map((el) => el.getAttribute("href"))),
    ).toEqual(["#experience"]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toHaveAttribute("data-revealed", "false");
});

test.afterAll(() => dbLock.release());

const topBarFrames = {
  "desktop-1920": { f: homeTopBarFigmaDesktop, at: homeTopBarOffsets.desktop, x: 512 },
  "desktop-1440": { f: homeTopBarFigmaDesktop, at: homeTopBarOffsets.desktop, x: 272 },
  "tablet-768": { f: homeTopBarFigma768, at: homeTopBarOffsets.tablet, x: 0 },
  "mobile-390": { f: homeTopBarFigma390, at: homeTopBarOffsets.mobile, x: 0 },
} as const;

test("[PRO-048] the static top navbar row matches Figma (1920 54:3704, 1440 2019:914, 768 65:2575, 390 65:679)", async ({
  page,
}, testInfo) => {
  const frame = topBarFrames[testInfo.project.name as keyof typeof topBarFrames];
  test.skip(!frame, "page viewports");
  await page.goto(`${prodOrigin}/`);
  const { f, at } = frame;
  const bar = slot(page, "home-top-bar");
  // In the page flow at the very top, above the hero, while the sticky bar waits for the hero to leave.
  expect((await bar.boundingBox())!.y).toBe(0);
  expect((await slot(page, "hero-inner").boundingBox())!.y).toBe(69);
  await expect(slot(page, "home-navbar")).toHaveAttribute("data-revealed", "false");
  await expectMatchesFigma(bar, f.row, light);
  const inner = slot(page, "home-top-bar-inner");
  await expectMatchesFigma(inner, f.inner, light);
  expect(Math.round((await inner.boundingBox())!.x)).toBe(frame.x);
  const row = slot(page, "home-top-bar-row");
  await expectMatchesFigma(row, f.navbar, light);
  await expectMatchesFigma(slot(page, "home-top-bar-brand"), f.brand, light);
  await expectMatchesFigma(slot(page, "home-top-bar-avatar"), f.avatar, light);
  await expectMatchesFigma(slot(page, "home-top-bar-name"), f.name, light);
  await expectMatchesFigma(slot(page, "home-top-bar-actions"), f.actions, light);
  const actions = slot(page, "home-top-bar-actions");
  const contact = actions.getByRole("link", { name: "Contact Me" });
  await expectMatchesFigma(contact, f.contact, light);
  await expectMatchesFigma(contact.locator("svg"), f.icon, light);
  const resume = actions.getByRole("button", { name: "Resume" });
  if ("menu" in f) {
    // 390: Resume is hidden (Figma 65:686 hidden) and the menu circle opens the menu sheet.
    await expect(resume).toBeHidden();
    const menu = slot(page, "home-top-bar-menu");
    await expectMatchesFigma(menu, f.menu, light);
    await expectMatchesFigma(menu.locator("svg"), f.menuIcon, light);
  } else {
    // The e2e profile has no resume: disabled, as in the hero.
    await expect(resume).toBeDisabled();
    await expectMatchesFigma(resume, f.resume, light);
    await expectMatchesFigma(resume.locator("svg"), f.icon, light);
    await expect(slot(page, "home-top-bar-menu")).toBeHidden();
  }
  const origin = (await row.boundingBox())!;
  for (const [name, offset] of Object.entries(at)) {
    const box = (await slot(page, `home-top-bar-${name}`).boundingBox())!;
    expect(Math.abs(box.x - origin.x - offset.x), `${name} x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.y - origin.y - offset.y), `${name} y`).toBeLessThanOrEqual(0.5);
  }
});

test("[PRO-048] the hatch stripes run through the top row into the hero (1440)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "1440 frame");
  await page.goto(`${prodOrigin}/`);
  for (const [side, x] of [
    ["left", 244],
    ["right", 1168],
  ] as const) {
    // One page layer (Figma `Background / side stripes` 2019:909) from the top of the page through the hero.
    const strip = (await slot(page, `page-stripe-${side}`).boundingBox())!;
    const hero = (await slot(page, "hero-inner").boundingBox())!;
    expect([Math.round(strip.x), Math.round(strip.width), strip.y]).toEqual([x, 28, 0]);
    expect(strip.y + strip.height).toBeGreaterThan(hero.y + hero.height);
  }
  // The rows are transparent outside the column, so the strip shows under them and their 1px bottom borders
  // cross it (Figma: the rows' strokes over the background stripes).
  for (const row of ["home-top-bar", "hero"]) {
    const el = row === "hero" ? page.locator("#hero") : slot(page, row);
    expect(await el.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  }
});

test("[PRO-048] the 390 row's menu button opens the menu sheet", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-390", "390 frame");
  await page.goto(`${prodOrigin}/`);
  await slot(page, "home-top-bar-menu").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("[PRO-048] the top row matches the Figma pixels outside text (1440 2019:915, 390 65:680)", async ({
  page,
}, testInfo) => {
  test.skip(!["desktop-1440", "mobile-390"].includes(testInfo.project.name), "1440 and 390 frames");
  await page.goto(`${prodOrigin}/`);
  // The e2e profile has no resume (Figma draws it enabled) and no photo (Figma's sample photo): the disabled
  // button is compared at full opacity, the avatar circle is masked (its 32px box and radius are strict above).
  await slot(page, "home-top-bar-actions")
    .locator("button:disabled")
    .evaluate((el) => {
      (el as HTMLElement).style.opacity = "1";
    });
  await expectScreenshotMatchesFigma(slot(page, "home-top-bar-inner"), "home-top-bar", {
    maskElements: [slot(page, "home-top-bar-avatar")],
    maskImages: true,
    // 16px file-01 and mail-01, 20px menu-01 (three svgs in the row; Figma snaps their 1.5px strokes to whole
    // pixels, Chrome anti-aliases them): measured 68 (1440) and 43 (390) outside the arcs, all inside the icon
    // boxes; 8 + 3 x 22 = 74.
    iconBudget: 22,
  });
});
