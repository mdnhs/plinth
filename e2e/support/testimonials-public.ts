import { eq } from "drizzle-orm";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import {
  DRAWN_CARDS,
  TINT_FILL,
  quoteCardFigma,
  roleLinesOf,
  testimonialsSectionFigma,
  type Width,
} from "../../src/features/testimonials/components/public/testimonials-public.figma";
import { avatarTint } from "../../src/features/testimonials/lib/format";
import { testimonialAvatarVariants } from "../../src/features/testimonials/schemas/testimonials";
import {
  education,
  experience,
  experienceOrder,
  experienceSlugRedirect,
  profile,
  project,
  projectOrder,
  projectSlugRedirect,
  siteSettings,
  techStackGroups,
  testimonials,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_TESTIMONIALS_SECTION, seedSample } from "../../src/server/db/seed-sample";
import type { FixtureTestimonial } from "../fixtures/testimonials/admin";
import { PUBLIC_TESTIMONIALS } from "../fixtures/testimonials/public";
import { setStructuredData } from "./education-public";
import {
  E2E_MEDIA_BASE,
  revalidateEducationOrder,
  revalidateTechStack,
  deleteBlogPosts,
  revalidateTestimonials,
  type PublicFixture,
} from "./experience-public";
import { expectMatchesFigma } from "./figma-expect";
import { prodOrigin } from "./servers";
import type { E2eTheme } from "./theme";
import { clearGithubState } from "./github-fixture";

/*
 * Fixtures of the public Testimonials e2e spec: the drawn three cards (`e2e/fixtures/testimonials/public.ts`) inserted
 * straight into the test branch; only the Testimonials section follows the hero (roles, projects, education and the
 * stack removed); every cache is revalidated through the API. A photo is stored as processed `-w128|256` keys under
 * the fictional `E2E_MEDIA_BASE`, answered by `serveE2eMedia` (a generated grey image, never a real person).
 */

export type LayoutEntry = { title?: string; intro?: string; visible?: boolean };

/** The stored key of a fixture photo (its `-w256` variant, as the editor stores it). */
export const PHOTO_KEY = "uploads/2026/12/e2e-testimonial-photo-w256.webp";

/** A fixture row with the fixture photo. */
export const withPhoto = (row: FixtureTestimonial): FixtureTestimonial => ({
  ...row,
  avatarKey: PHOTO_KEY,
  avatarVariants: testimonialAvatarVariants(PHOTO_KEY),
});

/** Sets the homepage layout's `testimonials` entry through the API (revalidates `homepage-layout`). */
export async function setTestimonialsLayout(api: APIRequestContext, options: LayoutEntry = {}) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  type Entry = { type: string; visible: boolean; title?: string; intro?: string };
  const sections = layout.sections as Entry[];
  // Always written: `seedSample` sets the sample title and intro straight in the database (no revalidation).
  const next = sections.map((s) => {
    if (s.type !== "testimonials") return s;
    const rest = { ...s };
    delete rest.title;
    delete rest.intro;
    return {
      ...rest,
      visible: options.visible ?? true,
      ...(options.title ? { title: options.title } : {}),
      ...(options.intro ? { intro: options.intro } : {}),
    };
  });
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections: next, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Saves the current experience and projects orders unchanged: revalidates their tags after rows were removed. */
async function revalidateOthers(api: APIRequestContext) {
  for (const path of ["experience", "projects"]) {
    const list = await (await api.get(`${prodOrigin}/api/admin/${path}`)).json();
    const res = await api.put(`${prodOrigin}/api/admin/${path}/order`, {
      data: { ids: (list.items as { id: string }[]).map((i) => i.id), version: list.orderVersion },
    });
    expect(res.ok(), `PUT /api/admin/${path}/order: ${res.status()}`).toBe(true);
  }
}

/**
 * Replaces the testimonials with `rows` (in order; `visible: false` hides one), removes the roles, projects, education
 * and stack (only the Testimonials section follows the hero), publishes the sample profile, points the media base at
 * `E2E_MEDIA_BASE`, sets the layout entry and revalidates every public read through the API.
 */
export async function seedPublicTestimonials(
  fx: PublicFixture,
  rows: FixtureTestimonial[] = PUBLIC_TESTIMONIALS,
  layout: LayoutEntry = SAMPLE_TESTIMONIALS_SECTION,
) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  await db.delete(profile);
  await db.delete(education);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  await db.delete(experience);
  await db.delete(project);
  await db.delete(education);
  await db.delete(techStackGroups);
  await db.delete(testimonials);
  for (const [position, row] of rows.entries()) {
    await db.insert(testimonials).values({ ...structuredClone(row), position });
  }
  await db
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: E2E_MEDIA_BASE,
    })
    .where(eq(siteSettings.id, 1));
  await setTestimonialsLayout(api, layout);
  await setStructuredData(api, true);
  await revalidateOthers(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
}

/** Leaves no testimonials and no storage settings behind; the layout entry back to its default. */
export async function clearPublicTestimonials(fx: PublicFixture) {
  const { db, api } = fx;
  await db.delete(testimonials);
  await db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setTestimonialsLayout(api, {});
  await revalidateTestimonials(api);
}

export type AdminRow = {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string;
  company: string;
  initials: string;
  avatarKey: string | null;
  visible: boolean;
  version: number;
};

/** The admin list (every testimonial with its version, the order version) for writes through the admin API. */
export async function adminTestimonials(api: APIRequestContext) {
  const res = await api.get(`${prodOrigin}/api/admin/testimonials`);
  expect(res.ok(), `GET /api/admin/testimonials: ${res.status()}`).toBe(true);
  return (await res.json()) as { items: AdminRow[]; orderVersion: number };
}

/** The save body of an admin row with `over` applied. */
export function saveBody(row: AdminRow, over: Partial<AdminRow> = {}) {
  const t = { ...row, ...over };
  return {
    testimonial: {
      quote: t.quote,
      authorName: t.authorName,
      authorRole: t.authorRole,
      company: t.company,
      initials: t.initials,
      avatarKey: t.avatarKey,
      visible: t.visible,
    },
    version: row.version,
  };
}

export const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
export const cards = (page: Page) => page.locator('#testimonials [data-slot="quote-card"]');

/** Opens `/` and waits for the hero, the fonts and every testimonial photo. */
export async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const section = page.locator("#testimonials");
  if (await section.count()) {
    await section.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page
          .locator("#testimonials img")
          .evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete)),
      )
      .toBe(true);
  }
}

/** The element's top-left corner relative to `base`. */
export async function offsetOf(el: Locator, base: Locator) {
  const [a, b] = [(await el.boundingBox())!, (await base.boundingBox())!];
  return { x: a.x - b.x, y: a.y - b.y };
}

/** One card's parts against `quoteCardFigma` (TST-062). */
export async function strictCard(
  card: Locator,
  values: ReturnType<typeof quoteCardFigma>,
  theme: E2eTheme,
) {
  await expectMatchesFigma(card, values.card, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-top"]'), values.top, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-mark"]'), values.mark, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-quote"]'), values.quote, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-author"]'), values.author, theme);
  await expectMatchesFigma(card.locator('[data-slot="avatar"]'), values.avatar, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-who"]'), values.who, theme);
  await expectMatchesFigma(card.locator('[data-slot="quote-card-name"]'), values.name, theme);
  if (await card.locator('[data-slot="quote-card-role"]').count())
    await expectMatchesFigma(card.locator('[data-slot="quote-card-role"]'), values.role, theme);
}

/**
 * The strict layer of the section at one width (TST-061): header and content rows, the list, the drawn cards and
 * their parts, the drawn offsets (Top at 21, the quote 38 below the mark, the author at the card's bottom inset 21,
 * the Who column 50 in).
 */
export async function strictSection(page: Page, w: Width, theme: E2eTheme) {
  const f = testimonialsSectionFigma(w);
  await expectMatchesFigma(slot(page, "testimonials-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "testimonials-header-inner"), f.headerInner, theme);
  const header = page.locator('#testimonials [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "testimonials-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(slot(page, "testimonials-body"), f.body, theme);
  await expectMatchesFigma(slot(page, "testimonials-list"), f.list, theme);
  const list = slot(page, "testimonials-list");
  for (const [i, drawn] of DRAWN_CARDS[w].entries()) {
    const card = cards(page).nth(i);
    const values = quoteCardFigma(drawn, roleLinesOf(w, i) as 1 | 2, TINT_FILL[avatarTint(i)]);
    await strictCard(card, values, theme);
    const near = async (
      el: Locator,
      base: Locator,
      want: { x: number; y: number },
      name: string,
    ) => {
      const at = await offsetOf(el, base);
      expect(Math.abs(at.x - want.x), `card ${i} ${name} x (${at.x})`).toBeLessThanOrEqual(1);
      expect(Math.abs(at.y - want.y), `card ${i} ${name} y (${at.y})`).toBeLessThanOrEqual(1);
    };
    await near(card.locator('[data-slot="quote-card-top"]'), card, { x: 21, y: 21 }, "top");
    await near(card.locator('[data-slot="quote-card-quote"]'), card, { x: 21, y: 59 }, "quote");
    const authorH = values.author.height;
    await near(
      card.locator('[data-slot="quote-card-author"]'),
      card,
      { x: 21, y: drawn.height - 21 - authorH },
      "author",
    );
    await near(
      card.locator('[data-slot="quote-card-who"]'),
      card.locator('[data-slot="quote-card-author"]'),
      { x: 50, y: (authorH - values.who.height) / 2 },
      "who",
    );
    await near(
      card.locator('[data-slot="avatar"]'),
      card.locator('[data-slot="quote-card-author"]'),
      { x: 0, y: (authorH - 40) / 2 },
      "avatar",
    );
  }
  // The drawn grid: the cards' positions in the Quotes frame.
  const at = await Promise.all(DRAWN_CARDS[w].map((_, i) => offsetOf(cards(page).nth(i), list)));
  const want =
    w >= 1440
      ? [
          { x: 0, y: 0 },
          { x: 282, y: 0 },
          { x: 564, y: 0 },
        ]
      : w === 768
        ? [
            { x: 0, y: 0 },
            { x: 360, y: 0 },
            { x: 0, y: 248 },
          ]
        : [
            { x: 0, y: 0 },
            { x: 0, y: 224 },
            { x: 0, y: 448 },
          ];
  for (const [i, p] of want.entries()) {
    expect(Math.abs(at[i]!.x - p.x), `card ${i} x`).toBeLessThanOrEqual(1);
    expect(Math.abs(at[i]!.y - p.y), `card ${i} y`).toBeLessThanOrEqual(1);
  }
}
