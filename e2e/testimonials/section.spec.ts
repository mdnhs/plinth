import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  TINT_FILL,
  countWidths,
  quoteCardFigma,
  type Width,
} from "../../src/features/testimonials/components/public/testimonials-public.figma";
import { avatarTint } from "../../src/features/testimonials/lib/format";
import { education } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import {
  BENGALI_TESTIMONIAL,
  HIDDEN_TESTIMONIAL,
  PUBLIC_TESTIMONIALS,
  WITH_HIDDEN,
  countFixture,
} from "../fixtures/testimonials/public";
import { e2eDbLock } from "../support/db-lock";
import { figmaEducation } from "../support/education-public";
import {
  expectPageStripes,
  openFixture,
  revalidateEducationOrder,
  serveE2eMedia,
  setPageTheme,
  stripeMasks,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import {
  PHOTO_KEY,
  adminTestimonials,
  cards,
  clearPublicTestimonials,
  offsetOf,
  openHome,
  saveBody,
  seedPublicTestimonials,
  slot,
  strictCard,
  strictSection,
  withPhoto,
} from "../support/testimonials-public";
import type { E2eTheme } from "../support/theme";

/*
 * The home Testimonials section (TST-008, TST-022, TST-027, TST-060..TST-065, TST-075, TST-086, TST-087) against the
 * production server on the test branch: the Figma rows at the four widths (strict and pixel layers) with the drawn
 * three cards, the undrawn counts and card variants (strict only), the page-vs-API comparison, publish-then-fetch and
 * visibility. Data rules run once, at 1440.
 */

// Seeding through the database and the admin API takes a few seconds per test.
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

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicTestimonials(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  // Each test seeds after its own width check (the API's per-client budget, as the Education spec).
  await serveE2eMedia(page);
});

const sectionOrder = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
  );

/** Reloads `/` until `read` answers `expected` (bounded): a skipped revalidation keeps the old page. */
async function reloadUntil<T>(page: Page, read: () => Promise<T>, expected: T) {
  await expect
    .poll(
      async () => {
        await page.reload();
        return read();
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .toEqual(expected);
}

const names = (page: Page) =>
  page.locator('#testimonials [data-slot="quote-card-name"]').allTextContents();

test("[TST-061] the home Testimonials section matches the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedPublicTestimonials(fx!);
  await openHome(page);
  await strictSection(page, w, light);
  const inner = (await slot(page, "testimonials-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  const tall = await page.evaluate(() => document.body.scrollHeight >= window.innerHeight);
  if (tall) await expectPageStripes(page, w);
});

test("[TST-061] the whole home Testimonials section (divider, header, content) matches the Figma frame pixels", async ({
  page,
}) => {
  await seedPublicTestimonials(fx!);
  await openHome(page);
  await expectScreenshotMatchesFigma(page.locator("#testimonials"), "testimonials-home-section", {
    // The hatch phase depends on the page height above the section (OD-133), as the other home sections.
    // The cards pass at the default budget (no extra pixels, docs/testing.md).
    maskElements: await stripeMasks(page),
  });
});

test("[TST-087] the home section passes the strict layer in Dark and in the violet accent; only the brand tint follows the accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicTestimonials(fx!);
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictSection(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictSection(page, w, violet);
  const colours = () =>
    page.evaluate(() => {
      const css = (el: Element) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.borderTopColor, s.color];
      };
      const card = document.querySelectorAll('#testimonials [data-slot="quote-card"]');
      const avatars = document.querySelectorAll('#testimonials [data-slot="avatar"]');
      return {
        parts: [...card].flatMap((c) =>
          [
            c,
            c.querySelector('[data-slot="quote-card-mark"]')!,
            c.querySelector('[data-slot="quote-card-quote"]')!,
            c.querySelector('[data-slot="quote-card-name"]')!,
            c.querySelector('[data-slot="quote-card-role"]')!,
          ].map(css),
        ),
        avatars: [...avatars].map((a) => getComputedStyle(a).backgroundColor),
      };
    });
  const inViolet = await colours();
  await setPageTheme(page, "light", "green");
  const inGreen = await colours();
  expect(inGreen.parts).toEqual(inViolet.parts);
  // The brand-muted tint (first card) follows the accent; warning-subtle and muted do not.
  expect(inGreen.avatars[0]).not.toEqual(inViolet.avatars[0]);
  expect(inGreen.avatars.slice(1)).toEqual(inViolet.avatars.slice(1));
});

test("[TST-062] cards show the decorative quote mark, the photo's -w128/-w256 variants (alt empty) or the initials in the index tint", async ({
  page,
}, info) => {
  once(info);
  await seedPublicTestimonials(fx!, [
    withPhoto(PUBLIC_TESTIMONIALS[0]!),
    ...PUBLIC_TESTIMONIALS.slice(1),
  ]);
  await openHome(page);
  for (const mark of await page.locator('#testimonials [data-slot="quote-card-mark"]').all()) {
    await expect(mark).toHaveAttribute("aria-hidden", "true");
    await expect(mark).toHaveText("“");
  }
  const img = cards(page).nth(0).locator('[data-slot="avatar"] img');
  await expect(img).toHaveAttribute("alt", "");
  await expect(img).toHaveJSProperty("complete", true);
  const base = PHOTO_KEY.replace(/-w256\.webp$/, "");
  expect(await img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toMatch(
    new RegExp(`${base}-w(128|256)\\.webp$`),
  );
  const srcset = (await img.getAttribute("srcset"))!;
  expect(srcset).toMatch(/-w128\.webp \d+w/);
  expect(srcset).toMatch(/-w256\.webp \d+w/);
  expect(srcset).not.toContain("-w512");
  expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
  await expect(cards(page).nth(0).locator('[data-slot="avatar"]')).not.toHaveText("HS");
  // The other two: their initials in the warning and muted tints (the display index).
  for (const [i, initials] of [
    [1, "PD"],
    [2, "PO"],
  ] as const) {
    const avatar = cards(page).nth(i).locator('[data-slot="avatar"]');
    await expect(avatar).toHaveText(initials);
    await expectMatchesFigma(
      avatar,
      { width: 40, height: 40, radius: 9999, background: TINT_FILL[avatarTint(i)] },
      light,
    );
  }
  // The avatar is hidden from assistive tech (the name is printed).
  expect(
    await cards(page)
      .nth(0)
      .locator('[data-slot="avatar"]')
      .evaluate((el) => el.closest('[aria-hidden="true"]') !== null),
  ).toBe(true);
});

test("[TST-062] a photo avatar, an empty role line and a Bengali name and quote (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  const noRole = { ...PUBLIC_TESTIMONIALS[1]!, authorRole: "", company: "" };
  await seedPublicTestimonials(fx!, [
    withPhoto(PUBLIC_TESTIMONIALS[0]!),
    noRole,
    BENGALI_TESTIMONIAL,
  ]);
  await openHome(page);
  const width = countWidths(w, 3)[0]!;
  for (const theme of [light, dark]) {
    await setPageTheme(page, theme.mode, theme.accent);
    // The photo: the 40px circle holding the cover image, no tint fill.
    const photo = quoteCardFigma({ width }, 1, null);
    await strictCard(cards(page).nth(0), photo, theme);
    await expectMatchesFigma(
      cards(page).nth(0).locator('[data-slot="avatar"] img'),
      { width: 40, height: 40, radius: 9999 },
      theme,
    );
    // No role line: the name alone, centred on the avatar (the drawn author row, 40 high).
    await strictCard(cards(page).nth(1), quoteCardFigma({ width }, 0, TINT_FILL.warning), theme);
    await expect(cards(page).nth(1).locator('[data-slot="quote-card-role"]')).toHaveCount(0);
    const nameAt = await offsetOf(
      cards(page).nth(1).locator('[data-slot="quote-card-name"]'),
      cards(page).nth(1).locator('[data-slot="quote-card-author"]'),
    );
    expect(Math.abs(nameAt.y - (40 - 19) / 2)).toBeLessThanOrEqual(1);
    // Bengali: the drawn card look; the quote and name grow the card instead of clipping.
    const bengali = cards(page).nth(2);
    await expectMatchesFigma(bengali, quoteCardFigma({ width }, 1, null).card, theme);
    await expectMatchesFigma(
      bengali.locator('[data-slot="quote-card-quote"]'),
      { color: "foreground-secondary", font: "body-default" },
      theme,
    );
  }
  await expect(cards(page).nth(2).locator("blockquote")).toHaveText(BENGALI_TESTIMONIAL.quote);
  await expect(cards(page).nth(2).locator('[data-slot="avatar"]')).toHaveText("রাক");
});

test("[TST-063] one, two, four and five cards follow the grid rules (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w === 1440, "1920, 768 and 390");
  for (const n of [1, 2, 4, 5]) {
    await seedPublicTestimonials(fx!, countFixture(n));
    await openHome(page);
    await expect(cards(page)).toHaveCount(n);
    const widths = countWidths(w, n);
    const list = slot(page, "testimonials-list");
    const boxes = await Promise.all(widths.map((_, i) => offsetOf(cards(page).nth(i), list)));
    const sizes = await Promise.all(
      widths.map(async (_, i) => (await cards(page).nth(i).boundingBox())!),
    );
    const columns = w === 390 || n === 1 ? 1 : w === 768 ? 2 : 3;
    for (const [i, want] of widths.entries()) {
      // "Product Designer · Kestrel Labs" (every third card from the second) wraps in a 266 card, as drawn (`125:376`).
      const roleLines = want <= 266 && i % 3 === 1 ? 2 : 1;
      await strictCard(
        cards(page).nth(i),
        quoteCardFigma({ width: want }, roleLines, TINT_FILL[avatarTint(i)]),
        light,
      );
      // Left-aligned in rows of `columns`, 16 apart; a card spanning the row starts at 0.
      const col = want > widths[0]! || n === 1 ? 0 : i % columns;
      expect(
        Math.abs(boxes[i]!.x - col * (want + 16)),
        `${n} cards: card ${i} x`,
      ).toBeLessThanOrEqual(1);
    }
    // Rows: the cards of a row share their top and height (stretched); the next row starts 16 below.
    for (let i = 1; i < n; i++) {
      const sameRow = columns > 1 && i % columns !== 0 && widths[i] === widths[0];
      if (sameRow) {
        expect(Math.abs(boxes[i]!.y - boxes[i - 1]!.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(sizes[i]!.height - sizes[i - 1]!.height)).toBeLessThanOrEqual(1);
      } else {
        const gap = boxes[i]!.y - (boxes[i - 1]!.y + sizes[i - 1]!.height);
        expect(Math.abs(gap - 16), `${n} cards: row gap before ${i}`).toBeLessThanOrEqual(1);
      }
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});

test("[TST-060] the Testimonials section renders at its layout position with id testimonials", async ({
  page,
}, info) => {
  once(info);
  await seedPublicTestimonials(fx!);
  await openHome(page);
  expect(await sectionOrder(page)).toEqual(["hero", "testimonials"]);
  await expect(page.locator("#testimonials")).toHaveClass(/scroll-mt-14/);
  await expect(page.locator("#testimonials h2")).toHaveText("Testimonials");
  await expect(page.locator('#testimonials [data-slot="section-header"] p')).toHaveText(
    "What teammates and clients say about working with me.",
  );
  // An education entry after it in the layout: Testimonials keeps its layout position (before Education).
  await fx!.db.insert(education).values({ ...figmaEducation(), position: 0 });
  await revalidateEducationOrder(fx!.api);
  // Integration (2026-12-08): another slice's spec may leave the Education entry hidden in the shared layout.
  const shown = await (await fx!.api.get(`${prodOrigin}/api/admin/sections`)).json();
  const visibleLayout = await fx!.api.put(`${prodOrigin}/api/admin/sections`, {
    data: {
      sections: (shown.sections as { type: string; visible: boolean }[]).map((s) =>
        s.type === "education" || s.type === "testimonials" ? { ...s, visible: true } : s,
      ),
      version: shown.version,
    },
  });
  expect(visibleLayout.ok(), `show Education: ${visibleLayout.status()}`).toBe(true);
  try {
    await openHome(page);
    await reloadUntil(page, () => sectionOrder(page), ["hero", "testimonials", "education"]);
    // Move Testimonials below Education in the layout: the page follows.
    const layout = await (await fx!.api.get(`${prodOrigin}/api/admin/sections`)).json();
    const sections = layout.sections as { type: string }[];
    const moved = sections.filter((s) => s.type !== "testimonials");
    moved.push(sections.find((s) => s.type === "testimonials")!);
    const res = await fx!.api.put(`${prodOrigin}/api/admin/sections`, {
      data: { sections: moved, version: layout.version },
    });
    expect(res.ok()).toBe(true);
    try {
      await openHome(page);
      await reloadUntil(page, () => sectionOrder(page), ["hero", "education", "testimonials"]);
    } finally {
      const back = await (await fx!.api.get(`${prodOrigin}/api/admin/sections`)).json();
      const restored = await fx!.api.put(`${prodOrigin}/api/admin/sections`, {
        data: { sections, version: back.version },
      });
      expect(restored.ok(), `restore the layout: ${restored.status()}`).toBe(true);
    }
  } finally {
    await fx!.db.delete(education);
    await revalidateEducationOrder(fx!.api);
  }
});

test("[TST-060] the section is skipped when the layout hides it or no testimonial is visible", async ({
  page,
}, info) => {
  once(info);
  await seedPublicTestimonials(fx!, PUBLIC_TESTIMONIALS, {
    title: "Testimonials",
    intro: "What teammates and clients say about working with me.",
    visible: false,
  });
  await openHome(page);
  await expect(page.locator("#testimonials")).toHaveCount(0);
  await seedPublicTestimonials(fx!, [HIDDEN_TESTIMONIAL]);
  await openHome(page);
  await expect(page.locator("#testimonials")).toHaveCount(0);
  expect(await page.content()).not.toContain(HIDDEN_TESTIMONIAL.quote);
});

test("[TST-027] no Testimonials link in the navbar, the mobile menu or a footer while the section shows", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1920 && w !== 390, "1920 and 390");
  await seedPublicTestimonials(fx!);
  await openHome(page);
  await expect(page.locator("#testimonials")).toBeVisible();
  const links = page.locator('a[href="#testimonials"], a[href$="/#testimonials"]');
  await expect(links).toHaveCount(0);
  await expect(page.locator("a").filter({ hasText: /^Testimonials$/ })).toHaveCount(0);
  await expect(page.locator('footer a[href*="testimonials"]')).toHaveCount(0);
  if (w === 390) {
    await slot(page, "home-top-bar-menu").click();
    const menu = page.getByRole("dialog");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("link", { name: /Testimonials/ })).toHaveCount(0);
    await expect(menu.locator('a[href*="testimonials"]')).toHaveCount(0);
  }
});

test("[TST-022] the rendered cards equal GET /api/testimonials (a hidden testimonial and a photo in the fixture)", async ({
  page,
  request,
}, info) => {
  once(info);
  await seedPublicTestimonials(fx!, [withPhoto(WITH_HIDDEN[0]!), ...WITH_HIDDEN.slice(1)]);
  await openHome(page);
  const rendered = await cards(page).evaluateAll((els) =>
    els.map((card) => {
      const img = card.querySelector('[data-slot="avatar"] img') as HTMLImageElement | null;
      const src = img ? new URL(img.currentSrc || img.src) : null;
      return {
        quote: card.querySelector("blockquote")!.textContent,
        name: card.querySelector('[data-slot="quote-card-name"]')!.textContent,
        roleLine: card.querySelector('[data-slot="quote-card-role"]')?.textContent ?? "",
        initials: img ? null : card.querySelector('[data-slot="avatar"]')!.textContent,
        photoHost: src?.host ?? null,
        photoBase: src ? src.pathname.replace(/-w\d+\.webp$/, "") : null,
      };
    }),
  );
  const res = await request.get(`${prodOrigin}/api/testimonials`);
  expect(res.ok()).toBe(true);
  const api = (await res.json()) as {
    items: {
      quote: string;
      name: string;
      roleLine: string;
      initials: string;
      avatar: { url: string; url2x: string } | null;
    }[];
  };
  expect(rendered).toEqual(
    api.items.map((t) => ({
      quote: t.quote,
      name: t.name,
      roleLine: t.roleLine,
      // The page shows the initials only without a photo; the API always carries them.
      initials: t.avatar ? null : t.initials,
      photoHost: t.avatar ? new URL(t.avatar.url).host : null,
      photoBase: t.avatar ? new URL(t.avatar.url).pathname.replace(/-w\d+\.webp$/, "") : null,
    })),
  );
  // The fixture's shape is what the comparison relies on: three visible cards, a photo first, nothing hidden.
  expect(rendered).toHaveLength(3);
  expect(rendered[0]!.photoHost).not.toBeNull();
  expect(JSON.stringify(api)).not.toContain(HIDDEN_TESTIMONIAL.authorName);
});

test("[TST-008] a hidden testimonial never reaches the home section", async ({ page }, info) => {
  once(info);
  await seedPublicTestimonials(fx!, WITH_HIDDEN);
  await openHome(page);
  expect(await names(page)).toEqual(["Teammate name", "Teammate name", "Client name"]);
  const html = await page.content();
  for (const text of [HIDDEN_TESTIMONIAL.quote, HIDDEN_TESTIMONIAL.authorName, "Secret Role"])
    expect(html, text).not.toContain(text);
});

test("[TST-064] a quote edit, a hide, a reorder and a delete reach / without a redeploy (page loaded before each write)", async ({
  page,
}, info) => {
  once(info);
  await seedPublicTestimonials(fx!);
  const { api } = fx!;
  const quotes = () => page.locator("#testimonials blockquote").allTextContents();
  const initials = () => page.locator('#testimonials [data-slot="avatar"]').allTextContents();
  await openHome(page);
  expect(await initials()).toEqual(["HS", "PD", "PO"]);

  // Edit a quote.
  let state = await adminTestimonials(api);
  const first = state.items[0]!;
  const edited = await api.put(`${prodOrigin}/api/admin/testimonials/${first.id}`, {
    data: saveBody(first, { quote: "An edited quote that reaches the page." }),
  });
  expect(edited.status(), await edited.text()).toBe(200);
  await reloadUntil(
    page,
    async () => (await quotes())[0],
    "An edited quote that reaches the page.",
  );

  // Hide the second.
  state = await adminTestimonials(api);
  const second = state.items[1]!;
  const hidden = await api.put(`${prodOrigin}/api/admin/testimonials/${second.id}`, {
    data: saveBody(second, { visible: false }),
  });
  expect(hidden.status(), await hidden.text()).toBe(200);
  await reloadUntil(page, initials, ["HS", "PO"]);

  // Reorder: the last first.
  state = await adminTestimonials(api);
  const reordered = await api.put(`${prodOrigin}/api/admin/testimonials/order`, {
    data: { ids: [...state.items].reverse().map((t) => t.id), version: state.orderVersion },
  });
  expect(reordered.status(), await reordered.text()).toBe(200);
  await reloadUntil(page, initials, ["PO", "HS"]);

  // Delete the first shown (PO).
  state = await adminTestimonials(api);
  const po = state.items.find((t) => t.initials === "PO")!;
  const deleted = await api.delete(`${prodOrigin}/api/admin/testimonials/${po.id}`, {
    data: { version: po.version },
  });
  expect(deleted.status(), await deleted.text()).toBe(200);
  await reloadUntil(page, initials, ["HS"]);
});

test("[TST-065] /testimonials and /testimonials/<anything> are 404; a hidden testimonial is absent from / and the API", async ({
  page,
  request,
}, info) => {
  once(info);
  for (const path of ["/testimonials", "/testimonials/x", "/testimonials/teammate-name"]) {
    const res = await request.get(`${prodOrigin}${path}`);
    expect(res.status(), path).toBe(404);
  }
  await seedPublicTestimonials(fx!, WITH_HIDDEN);
  await openHome(page);
  await expect(cards(page)).toHaveCount(3);
  expect(await page.content()).not.toContain(HIDDEN_TESTIMONIAL.quote);
  const api = await (await request.get(`${prodOrigin}/api/testimonials`)).text();
  expect(api).not.toContain(HIDDEN_TESTIMONIAL.quote);
});

test("[TST-075] the home page's JSON-LD carries no testimonial text", async ({ page }, info) => {
  once(info);
  await seedPublicTestimonials(fx!);
  // One visible education entry, so `/` carries a JSON-LD block (Education's credentials, the only one on `/`):
  // without it the check below would have nothing to look at.
  await fx!.db.insert(education).values({ ...figmaEducation(), position: 0 });
  await revalidateEducationOrder(fx!.api);
  try {
    await openHome(page);
    await expect(page.locator("#testimonials")).toBeVisible();
    await expect(page.locator("#education")).toBeVisible();
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((e) => e.textContent ?? ""));
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.join("\n")).toContain(figmaEducation().institution);
    const texts = PUBLIC_TESTIMONIALS.flatMap((t) => [
      t.quote,
      t.authorName,
      t.authorRole!,
      t.company!,
    ]);
    for (const block of blocks) {
      expect(block).not.toMatch(/"@type":\s*"(Review|Rating|AggregateRating)"/);
      for (const text of texts) expect(block, `JSON-LD mentions ${text}`).not.toContain(text);
    }
  } finally {
    await fx!.db.delete(education);
    await revalidateEducationOrder(fx!.api);
  }
});

test("[TST-086] the home page with the Testimonials section passes axe in Light and Dark", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicTestimonials(fx!, [
    withPhoto(PUBLIC_TESTIMONIALS[0]!),
    ...PUBLIC_TESTIMONIALS.slice(1),
  ]);
  await openHome(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});

test("[TST-086] one list of figures (blockquote and figcaption); a Bengali name and quote render unclipped", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicTestimonials(fx!, [BENGALI_TESTIMONIAL, ...PUBLIC_TESTIMONIALS]);
  await openHome(page);
  const section = page.locator("#testimonials");
  await expect(section.getByRole("list")).toHaveCount(1);
  const items = section.getByRole("list").getByRole("listitem");
  await expect(items).toHaveCount(4);
  for (const li of await items.all()) {
    const figure = li.getByRole("figure");
    await expect(figure).toHaveCount(1);
    await expect(figure.locator("blockquote")).toHaveCount(1);
    await expect(figure.locator("figcaption")).toHaveCount(1);
  }
  // The decorative parts are hidden; the name is read.
  const snapshot = await section.getByRole("list").ariaSnapshot();
  expect(snapshot).not.toContain("“");
  expect(snapshot).toContain(BENGALI_TESTIMONIAL.authorName);
  const card = cards(page).nth(0);
  await expect(card.locator("blockquote")).toHaveText(BENGALI_TESTIMONIAL.quote);
  for (const sel of [
    "blockquote",
    '[data-slot="quote-card-name"]',
    '[data-slot="quote-card-role"]',
    '[data-slot="avatar"]',
  ]) {
    const clipped = await card
      .locator(sel)
      .evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    expect(clipped, `${sel} clipped`).toBe(false);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
