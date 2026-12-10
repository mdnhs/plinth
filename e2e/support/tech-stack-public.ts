import { eq } from "drizzle-orm";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import {
  TECH_ROWS,
  techGroupFigma,
  techPillFigma,
  techPillOffsets,
  techStackSectionFigma,
  type Width,
} from "../../src/features/tech-stack/components/public/tech-stack-public.figma";
import { technologyLogoVariants } from "../../src/features/tech-stack/schemas/tech-stack";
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
  techStackSettings,
  technologies,
  testimonials,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { SAMPLE_TECH_STACK_SECTION, seedSample } from "../../src/server/db/seed-sample";
import { logoKey, logoOfKey, logoWebp, type FixtureGroup } from "../fixtures/tech-stack/admin";
import { PUBLIC_DISPLAY, PUBLIC_STACK } from "../fixtures/tech-stack/public";
import {
  E2E_MEDIA_BASE,
  revalidateEducationOrder,
  revalidateTechStack,
  deleteBlogPosts,
  revalidateTestimonials,
  type PublicFixture,
} from "./experience-public";
import { setStructuredData } from "./education-public";
import { expectMatchesFigma } from "./figma-expect";
import { prodOrigin } from "./servers";
import type { E2eTheme } from "./theme";
import { clearGithubState } from "./github-fixture";

/*
 * Fixtures of the public Tech Stack e2e specs: the home-drawn stack (`e2e/fixtures/tech-stack/public.ts`) inserted
 * straight into the test branch with its logos stored as processed `-w128|256` keys under the fictional storage
 * `E2E_MEDIA_BASE`, answered by `serveStackLogos` with the Figma SVG exports rasterised to WebP. Only the Tech Stack
 * section follows the hero (roles, projects and education removed); every cache is revalidated through the API.
 */

export type DisplayFixture =
  | typeof PUBLIC_DISPLAY
  | (Omit<typeof PUBLIC_DISPLAY, "scrollSpeed"> & {
      scrollSpeed: "slow" | "medium" | "fast";
    });

/** Sets the homepage layout's `stack` entry through the API (revalidates `homepage-layout`). */
export async function setStackLayout(
  api: APIRequestContext,
  options: { title?: string; intro?: string; visible?: boolean } = {},
) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  type Entry = { type: string; visible: boolean; title?: string; intro?: string };
  const sections = layout.sections as Entry[];
  const want = { visible: options.visible ?? true, title: options.title, intro: options.intro };
  // Always written, even when the stored entry already matches: `seedSample` sets the sample title and intro
  // straight in the database (no revalidation), so only a save makes the cached layout follow.
  const next = sections.map((s) => {
    if (s.type !== "stack") return s;
    const rest = { ...s };
    delete rest.title;
    delete rest.intro;
    return {
      ...rest,
      visible: want.visible,
      ...(want.title ? { title: want.title } : {}),
      ...(want.intro ? { intro: want.intro } : {}),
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
 * Replaces the stack with `groups` (in order; a technology's `visible: false` hides it), stores `display`, removes the
 * roles, projects and education (only the Tech Stack section follows the hero), publishes the sample profile, points
 * the media base at `E2E_MEDIA_BASE`, sets the drawn title and intro on the layout entry and revalidates every public
 * read through the API (the group order save revalidates `tech-stack`).
 */
export async function seedPublicStack(
  fx: PublicFixture,
  groups: FixtureGroup[] = PUBLIC_STACK,
  display: DisplayFixture = PUBLIC_DISPLAY,
  layout: { title?: string; intro?: string; visible?: boolean } = SAMPLE_TECH_STACK_SECTION,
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
  // The sample testimonials would add a Testimonials section (TST-060): these specs compare the stack only.
  await db.delete(testimonials);
  await db.delete(techStackGroups);
  await db.delete(techStackSettings);
  for (const [gi, group] of groups.entries()) {
    const [g] = await db
      .insert(techStackGroups)
      .values({ name: group.name, position: gi })
      .returning({ id: techStackGroups.id });
    for (const [ti, tech] of group.technologies.entries()) {
      const key = tech.logo ? logoKey(tech.logo) : null;
      await db.insert(technologies).values({
        groupId: g!.id,
        name: tech.name,
        monogram: tech.monogram ?? "",
        logoKey: key,
        logoVariants: technologyLogoVariants(key),
        visible: tech.visible ?? true,
        position: ti,
      });
    }
  }
  await db.insert(techStackSettings).values({ id: 1, ...display, groupsVersion: 1, version: 1 });
  await db
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: E2E_MEDIA_BASE,
    })
    .where(eq(siteSettings.id, 1));
  await setStackLayout(api, layout);
  await setStructuredData(api, true);
  await revalidateOthers(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
}

/** Leaves no stack, no display row and no storage settings behind; the layout entry back to its default. */
export async function clearPublicStack(fx: PublicFixture) {
  const { db, api } = fx;
  await db.delete(techStackGroups);
  await db.delete(techStackSettings);
  await db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setStackLayout(api, {});
  await revalidateTechStack(api);
}

/** The admin state (groups with every technology, versions) for writes through the admin API. */
export async function adminStack(api: APIRequestContext) {
  const res = await api.get(`${prodOrigin}/api/admin/tech-stack`);
  expect(res.ok(), `GET /api/admin/tech-stack: ${res.status()}`).toBe(true);
  return (await res.json()) as {
    groups: {
      id: string;
      name: string;
      version: number;
      technologies: {
        id: string;
        groupId: string;
        name: string;
        monogram: string;
        logoKey: string | null;
        visible: boolean;
        version: number;
      }[];
    }[];
    settings: typeof PUBLIC_DISPLAY;
    groupsVersion: number;
    settingsVersion: number;
  };
}

/** Answers the fictional storage with the fixture logos (the Figma SVG exports as 256px WebP). */
export async function serveStackLogos(page: Page) {
  await page.route(`${E2E_MEDIA_BASE}/**`, async (route) => {
    const logo = logoOfKey(new URL(route.request().url()).pathname);
    if (!logo) return route.fulfill({ status: 404, body: "" });
    await route.fulfill({ body: await logoWebp(logo), contentType: "image/webp" });
  });
}

export const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

/** Opens `/` and waits for the hero, the fonts and every Tech Stack logo. */
export async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Every logo of the section's lists has loaded (the pixel layer and the src checks need them); the marquee copies
  // are lazy images off to the right and load when they slide in.
  const section = page.locator("#stack");
  if (await section.count()) {
    await section.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page.locator('#stack [data-slot="tech-group-list"] img').evaluateAll((imgs) =>
          imgs
            // A moving line's pills past the right edge are lazy and load as they slide in.
            .filter((i) => i.getBoundingClientRect().left < window.innerWidth)
            .every((i) => (i as HTMLImageElement).complete),
        ),
      )
      .toBe(true);
  }
}

export const groups = (page: Page) => page.locator('#stack [data-slot="tech-group"]');
export const pill = (page: Page, name: string) =>
  // The pills of each group's list (a moving line's copy is not counted).
  page.locator('#stack [data-slot="tech-group-list"] > [data-slot="tech-pill"]').filter({
    has: page.locator('[data-slot="tech-pill-label"]', { hasText: new RegExp(`^${name}$`) }),
  });

/** The element's top-left corner relative to `base`. */
async function offsetOf(el: Locator, base: Locator) {
  const [a, b] = [(await el.boundingBox())!, (await base.boundingBox())!];
  return { x: a.x - b.x, y: a.y - b.y };
}

/** How many pills each rendered row of a group holds (by their top edge). */
async function rowsOf(group: Locator) {
  const tops = await group
    .locator('[data-slot="tech-group-list"] > [data-slot="tech-pill"]')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  const rows: number[] = [];
  let last: number | undefined;
  for (const top of tops) {
    if (top === last) rows[rows.length - 1]!++;
    else rows.push(1);
    last = top;
  }
  return rows;
}

/** The strict layer of the section at one width (TEC-061): rows, header, content, groups, pills and offsets. */
export async function strictSection(page: Page, w: Width, theme: E2eTheme) {
  const f = techStackSectionFigma(w);
  const g = techGroupFigma(w);
  const p = techPillFigma;
  await expectMatchesFigma(slot(page, "stack-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "stack-header-inner"), f.headerInner, theme);
  const header = page.locator('#stack [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "stack-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(slot(page, "tech-stack-groups"), f.groups, theme);
  const first = groups(page).nth(0);
  await expectMatchesFigma(first, g.firstGroup, theme);
  await expectMatchesFigma(groups(page).nth(1), g.laterGroup, theme);
  await expectMatchesFigma(groups(page).nth(2), g.laterGroup, theme);
  for (const i of [0, 1, 2])
    await expectMatchesFigma(
      groups(page).nth(i).locator('[data-slot="tech-group-label"]'),
      g.label,
      theme,
    );
  await expectMatchesFigma(first.locator('[data-slot="tech-group-list"]'), g.tiles, theme);
  for (const name of ["Next.js", "React", "REST APIs", "GitHub"])
    await expectMatchesFigma(pill(page, name), p.pill, theme);
  await expectMatchesFigma(
    pill(page, "Next.js").locator('[data-slot="tech-pill-monogram"]'),
    p.monogram,
    theme,
  );
  await expectMatchesFigma(
    pill(page, "REST APIs").locator('[data-slot="tech-pill-monogram"]'),
    p.monogramNano,
    theme,
  );
  await expectMatchesFigma(
    pill(page, "React").locator('[data-slot="tech-pill-logo"]'),
    p.logo,
    theme,
  );
  for (const name of ["Next.js", "React"])
    await expectMatchesFigma(
      pill(page, name).locator('[data-slot="tech-pill-label"]'),
      p.label,
      theme,
    );
  // Offsets as drawn, within 1px: the label beside the 150 column (or above the pills at 390), the logo or tile at
  // (11, 9) and the label at (39, 10) inside the pill.
  const near = async (el: Locator, base: Locator, want: { x: number; y: number }, name: string) => {
    const at = await offsetOf(el, base);
    expect(Math.abs(at.x - want.x), `${name} x (${at.x})`).toBeLessThanOrEqual(1);
    expect(Math.abs(at.y - want.y), `${name} y (${at.y})`).toBeLessThanOrEqual(1);
  };
  const list = first.locator('[data-slot="tech-group-list"]');
  await near(list, first, w === 390 ? { x: 0, y: 24 } : { x: 174, y: 0 }, "tiles");
  await near(
    groups(page).nth(1).locator('[data-slot="tech-group-label"]'),
    groups(page).nth(1),
    w === 390 ? { x: 0, y: 0 } : { x: 0, y: 17 },
    "later label",
  );
  for (const name of ["Next.js", "React"]) {
    const lead = pill(page, name).locator(
      '[data-slot="tech-pill-monogram"], [data-slot="tech-pill-logo"]',
    );
    await near(lead, pill(page, name), techPillOffsets.lead, `${name} lead`);
    await near(
      pill(page, name).locator('[data-slot="tech-pill-label"]'),
      pill(page, name),
      techPillOffsets.label,
      `${name} label`,
    );
  }
  // The pills wrap into the drawn rows (their width hugs the label, so the rows are the layout proof).
  for (const [i, rows] of TECH_ROWS[w].entries())
    expect(await rowsOf(groups(page).nth(i)), `group ${i} rows`).toEqual(rows);
}

/**
 * The focused group list shows the 2px `ring` outline on its group row (offset 4) and nothing moves: the pills keep
 * their tops and sizes and the row its box (TEC-063, TEC-064; an outline takes no space, unlike the 1px border of `ring-focus`).
 */
export async function expectGroupFocusOutline(page: Page, index: number, listName: string) {
  const group = groups(page).nth(index);
  const pills = group.locator('[data-slot="tech-group-list"] > [data-slot="tech-pill"]');
  // The group box and every pill's top and size (a moving line's pills change x on their own).
  const boxes = async () => {
    const row = (await group.boundingBox())!;
    const items = await pills.evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return [r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100);
      }),
    );
    return { row: [row.x, row.y, row.width, row.height], items };
  };
  const list = page.getByRole("list", { name: listName });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const before = await boxes();
  await list.focus();
  await expect(list).toBeFocused();
  const style = await group.evaluate((el) => {
    const s = getComputedStyle(el);
    const probe = document.createElement("div");
    probe.className = "text-ring";
    document.body.append(probe);
    const ring = getComputedStyle(probe).color;
    probe.remove();
    return {
      style: s.outlineStyle,
      width: s.outlineWidth,
      offset: s.outlineOffset,
      color: s.outlineColor,
      ring,
    };
  });
  expect(style.style).toBe("solid");
  expect(style.width).toBe("2px");
  expect(style.offset).toBe("4px");
  expect(style.color).toBe(style.ring);
  expect(await boxes()).toEqual(before);
}
