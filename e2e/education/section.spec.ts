import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import {
  educationItemFigma,
  educationOffsets,
  educationSectionFigma,
  educationUndrawnFigma,
  type Width,
} from "../../src/features/education/components/public/education-public.figma";
import { techStackGroups, testimonials } from "../../src/server/db/schema";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  adminEducation,
  clearPublicEducation,
  EDUCATION_HOME_INTRO,
  educationLogo,
  figmaEducation,
  inputOf,
  seedPublicEducation,
  setEducationLayout,
  type EducationRow,
} from "../support/education-public";
import {
  expectPageStripes,
  openFixture,
  revalidateEducationOrder,
  revalidateExperience,
  revalidateTechStack,
  deleteBlogPosts,
  revalidateTestimonials,
  serveE2eMedia,
  setPageTheme,
  stripeMasks,
  type PublicFixture,
} from "../support/experience-public";
import { revalidateProjects } from "../support/projects-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";
import { clearGithubState } from "../support/github-fixture";

/*
 * The home Education section (EDU-022, EDU-060..EDU-065, EDU-086, EDU-087) against the production server on the
 * test branch: the Figma rows at the four widths (strict and pixel layers), the content rules, the page-vs-API
 * comparison, publish-then-fetch and visibility. Data rules run once, at 1440.
 */

test.describe.configure({ mode: "serial" });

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
const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
const light: E2eTheme = { mode: "light", accent: "green" };

/** A hidden degree and an ongoing course around the drawn entry (EDU-022, EDU-065). */
const HIDDEN: EducationRow = {
  type: "degree",
  degree: "MSc in Hidden Studies",
  institution: "Hidden University",
  location: "Nowhere",
  startYear: 2015,
  endYear: 2017,
  result: "",
  logoKey: null,
  logoVariants: [],
  visible: false,
};
const ONGOING_COURSE: EducationRow = {
  type: "course",
  degree: "Advanced React Patterns",
  institution: "Frontend Masters",
  location: "",
  startYear: 2024,
  endYear: null,
  result: "",
  logoKey: null,
  logoVariants: [],
  visible: true,
};

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicEducation(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  // Each test seeds after its own width check: seeding for tests that then skip would spend the API's per-client
  // request budget (120 a minute) and answer 429.
  await serveE2eMedia(page);
});

async function openHome(page: Page) {
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("#hero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The element's top-left corner relative to `base` (whole pixels, as Figma draws them; .5 rounds up). */
async function offsetOf(el: Locator, base: Locator) {
  const [a, b] = [(await el.boundingBox())!, (await base.boundingBox())!];
  return { x: a.x - b.x, y: a.y - b.y };
}

async function strictSection(page: Page, w: Width, theme: E2eTheme) {
  const f = educationSectionFigma(w);
  const c = educationItemFigma(w);
  await expectMatchesFigma(slot(page, "education-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slot(page, "education-header-inner"), f.headerInner, theme);
  const header = page.locator('#education [data-slot="section-header"]');
  await expectMatchesFigma(header, f.sectionHeader, theme);
  await expectMatchesFigma(header.locator("h2"), f.title, theme);
  await expectMatchesFigma(header.locator("p"), f.subtitle, theme);
  await expectMatchesFigma(slot(page, "education-content-inner"), f.contentInner, theme);
  await expectMatchesFigma(slot(page, "education-list"), f.list, theme);
  const item = page.locator('#education [data-slot="education-item"]').first();
  await expectMatchesFigma(item, c.item, theme);
  await expectMatchesFigma(item.locator('[data-slot="education-logo"]'), c.logo, theme);
  await expectMatchesFigma(item.locator('[data-slot="education-logo-image"]'), c.logoImage, theme);
  const card = item.locator('[data-slot="education-card"]');
  await expectMatchesFigma(card, c.card, theme);
  await expectMatchesFigma(card.locator('[data-slot="education-heading"]'), c.heading, theme);
  await expectMatchesFigma(card.locator('[data-slot="education-title"]'), c.title, theme);
  await expectMatchesFigma(
    card.locator('[data-slot="education-institution"]'),
    c.institution,
    theme,
  );
  await expectMatchesFigma(card.locator('[data-slot="education-program"]'), c.program, theme);
  await expectMatchesFigma(card.locator('[data-slot="education-years"]'), c.years, theme);
  const o = educationOffsets(w);
  // Offsets inside the item as drawn, within 1px (Chrome lays the text-width pill out at sub-pixel positions).
  const near = async (el: Locator, base: Locator, want: { x: number; y: number }, name: string) => {
    const at = await offsetOf(el, base);
    expect(Math.abs(at.x - want.x), `${name} x (${at.x})`).toBeLessThanOrEqual(1);
    expect(Math.abs(at.y - want.y), `${name} y (${at.y})`).toBeLessThanOrEqual(1);
  };
  await near(card, item, o.card, "card");
  await near(card.locator('[data-slot="education-heading"]'), card, o.heading, "heading");
  await near(card.locator('[data-slot="education-years"]'), card, o.years, "years");
  const logo = item.locator('[data-slot="education-logo"]');
  await near(item.locator('[data-slot="education-logo-image"]'), logo, o.logoImage, "logo image");
}

test("[EDU-061] the home Education section matches the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedPublicEducation(fx!, [figmaEducation()]);
  await openHome(page);
  await strictSection(page, w, light);
  const inner = (await slot(page, "education-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  // The stripes span the page content; with only the hero and this section the 1920 page is shorter than the
  // 1080 viewport, where the helper's "full document height" does not apply (the other home specs cover it).
  const tall = await page.evaluate(() => document.body.scrollHeight >= window.innerHeight);
  if (tall) await expectPageStripes(page, w);
});

test("[EDU-061] the whole home Education section (divider, header, content) matches the Figma frame pixels", async ({
  page,
}) => {
  await seedPublicEducation(fx!, [figmaEducation()]);
  await openHome(page);
  await expectScreenshotMatchesFigma(page.locator("#education"), "education-home-section", {
    // The logo is the flat e2e image here and the drawn emblem in Figma: the strict layer checks the logo box.
    maskImages: true,
    maskElements: [
      // The hatch phase depends on the page height above the section (OD-133), as the other home sections.
      ...(await stripeMasks(page)),
    ],
    // The years pill is compared (not masked): it hugs its text, which Chrome sets 0.8px narrower than Figma (79.2
    // against 80), so its left corners land on a sub-pixel (21 and 24 pixels on their arc bands, over the default
    // 16). The glyphs are masked like all text; the en dash itself is asserted as text ([EDU-062], [EDU-086]).
    cornerCap: 28,
  });
});

test("[EDU-087] the home section passes the strict layer in Dark and in the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicEducation(fx!, [figmaEducation()]);
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictSection(page, w, { mode: "dark", accent: "green" });
  await setPageTheme(page, "light", "violet");
  await strictSection(page, w, { mode: "light", accent: "violet" });
  // The card uses no accent colour: its colours are the same in green and violet.
  const colours = () =>
    page
      .locator('#education [data-slot="education-card"]')
      .evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).borderColor]);
  const violet = await colours();
  await setPageTheme(page, "light", "green");
  expect(await colours()).toEqual(violet);
});

test("[EDU-063] a Course and a Certificate render in the smaller style (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicEducation(fx!, [
    { ...ONGOING_COURSE, ...educationLogo("2") },
    { ...ONGOING_COURSE, type: "certificate", degree: "AWS Solutions Architect", endYear: 2024 },
  ]);
  await openHome(page);
  const u = educationUndrawnFigma(w);
  const items = page.locator('#education [data-slot="education-item"]');
  for (const theme of [light, { mode: "dark", accent: "green" } as E2eTheme]) {
    await setPageTheme(page, theme.mode, theme.accent);
    await expectMatchesFigma(
      items.nth(0).locator('[data-slot="education-logo"]'),
      u.smallLogo,
      theme,
    );
    await expectMatchesFigma(
      items.nth(0).locator('[data-slot="education-logo-image"]'),
      u.smallLogoImage,
      theme,
    );
    for (const i of [0, 1])
      await expectMatchesFigma(
        items.nth(i).locator('[data-slot="education-title"]'),
        u.smallTitle,
        theme,
      );
  }
  await expect(items.nth(0).locator('[data-slot="education-program"]')).toHaveText(
    "Course · In progress",
  );
  await expect(items.nth(1).locator('[data-slot="education-program"]')).toHaveText(
    "Certificate · Issued 2024",
  );
});

test("[EDU-062] the initials tile and an ongoing entry's badge (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicEducation(fx!, [
    { ...figmaEducation(), logoKey: null, logoVariants: [], startYear: 2024, endYear: null },
  ]);
  await openHome(page);
  const item = page.locator('#education [data-slot="education-item"]');
  const u = educationUndrawnFigma(w);
  const c = educationItemFigma(w);
  for (const theme of [light, { mode: "dark", accent: "green" } as E2eTheme]) {
    await setPageTheme(page, theme.mode, theme.accent);
    await expectMatchesFigma(item.locator('[data-slot="education-logo"]'), c.logo, theme);
    await expectMatchesFigma(
      item.locator('[data-slot="education-logo-initials"]'),
      u.initials,
      theme,
    );
    await expectMatchesFigma(item.locator('[data-slot="education-years"]'), c.years, theme);
  }
  await expect(item.locator('[data-slot="education-logo-initials"]')).toHaveText("WI");
  await expect(item.locator('[data-slot="education-years"]')).toHaveText("2024 – Present");
  await expect(item.locator('[data-slot="education-program"]')).toHaveText("In progress");
});

test("[EDU-060] the Education section renders at its layout position and the navbar links it", async ({
  page,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [figmaEducation()]);
  const { db, api } = fx!;
  // The sample roles and projects fill the tables again (the fixture emptied them): Experience and Projects render.
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  // The sample tech stack is left out: this test compares Experience, Projects and Education (the Tech Stack section
  // has its own layout-position test, TEC-060).
  await db.delete(techStackGroups);
  // The sample testimonials too (TST-060 has its own layout-position test).
  await db.delete(testimonials);
  await revalidateExperience(api);
  await revalidateProjects(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
  await openHome(page);
  // Let's Talk renders last whenever the sample contact content exists (MSG-070, e2e/contact): not this spec's subject.
  const order = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
    );
  // Default layout (SEC-003): experience, projects, testimonials, github, stack, education, blog, contact (sections
  // without content are skipped).
  expect(await order()).toEqual(["hero", "experience", "projects", "education"]);
  await expect(page.locator("#education")).toHaveClass(/scroll-mt-14/);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#education"]').first()).toHaveText(
    "Education",
  );
  // Move Education above Projects in the layout: the page follows.
  const layout = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
  const sections = layout.sections as { type: string }[];
  const moved = sections.filter((s) => s.type !== "education");
  moved.splice(
    moved.findIndex((s) => s.type === "projects"),
    0,
    sections.find((s) => s.type === "education")!,
  );
  try {
    const res = await api.put(`${prodOrigin}/api/admin/sections`, {
      data: { sections: moved, version: layout.version },
    });
    expect(res.ok()).toBe(true);
    // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
    await expect(async () => {
      await openHome(page);
      expect(await order()).toEqual(["hero", "experience", "education", "projects"]);
    }).toPass({ timeout: 30_000 });
  } finally {
    // Put the original order back even when an assertion above failed: later specs assert the section order.
    const back = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
    const restored = await api.put(`${prodOrigin}/api/admin/sections`, {
      data: { sections, version: back.version },
    });
    expect(restored.ok(), `restore the layout: ${restored.status()}`).toBe(true);
    const after = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
    expect((after.sections as { type: string }[]).map((s) => s.type)).toEqual(
      sections.map((s) => s.type),
    );
  }
});

test("[EDU-065] the layout hides the section and its navbar link", async ({ page }, info) => {
  once(info);
  await seedPublicEducation(fx!, [figmaEducation()]);
  await setEducationLayout(fx!.api, { intro: EDUCATION_HOME_INTRO, visible: false });
  await openHome(page);
  await expect(page.locator("#education")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#education"]')).toHaveCount(0);
});

test("[EDU-065] with no visible entry the section and its navbar link are skipped", async ({
  page,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [HIDDEN]);
  await openHome(page);
  await expect(page.locator("#education")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#education"]')).toHaveCount(0);
});

test("[EDU-008] a hidden entry never reaches the home section", async ({ page }, info) => {
  once(info);
  await seedPublicEducation(fx!, [figmaEducation(), HIDDEN]);
  await openHome(page);
  await expect(page.locator("#education h3")).toHaveText([figmaEducation().degree]);
  expect(await page.content()).not.toContain("Hidden University");
});

test("[EDU-008] the navbar link counts only visible entries (a hidden one alone adds no link)", async ({
  page,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [HIDDEN, { ...HIDDEN, degree: "BA Hidden" }]);
  await openHome(page);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#education"]')).toHaveCount(0);
});

test("[EDU-062] cards show the degree, institution and location, program line with the result, years and the -w128 logo", async ({
  page,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [{ ...figmaEducation(), result: "CGPA 3.50 / 4.00" }]);
  await openHome(page);
  const item = page.locator('#education [data-slot="education-item"]');
  await expect(item.getByRole("heading", { level: 3 })).toHaveText(figmaEducation().degree);
  expect(
    await item.locator('[data-slot="education-institution"]').evaluate((el) => el.textContent),
  ).toBe("Westbrook Institute of Technology  ·  Lisbon, Portugal");
  await expect(item.locator('[data-slot="education-program"]')).toHaveText(
    "4-year program · Graduated 2023 · CGPA 3.50 / 4.00",
  );
  await expect(item.locator('[data-slot="education-years"]')).toHaveText("2019 – 2023");
  const img = item.locator('[data-slot="education-logo"] img');
  await expect(img).toHaveAttribute("alt", "");
  await expect(img).toHaveJSProperty("complete", true);
  expect(await img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toMatch(/-w128\.webp$/);
  expect(await img.getAttribute("srcset")).toContain("-w256.webp 256w");
});

test("[EDU-022] the rendered cards equal GET /api/education (hidden entry and ongoing course in the fixture)", async ({
  page,
  request,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [
    { ...figmaEducation(), result: "CGPA 3.50 / 4.00" },
    HIDDEN,
    ONGOING_COURSE,
  ]);
  await openHome(page);
  const rendered = await page
    .locator('#education [data-slot="education-item"]')
    .evaluateAll((items) =>
      items.map((item) => {
        const text = (name: string) =>
          item.querySelector(`[data-slot="${name}"]`)?.textContent ?? null;
        const img = item.querySelector<HTMLImageElement>('[data-slot="education-logo"] img');
        return {
          type: item.getAttribute("data-type"),
          degree: item.querySelector("h3")?.textContent ?? null,
          institutionLine: text("education-institution"),
          programLine: text("education-program"),
          years: text("education-years"),
          logoHost: img ? new URL(img.currentSrc || img.src).host : null,
          logoFile: img ? new URL(img.currentSrc || img.src).pathname.split("/").pop() : null,
        };
      }),
    );
  const res = await request.get(`${prodOrigin}/api/education`);
  expect(res.ok()).toBe(true);
  const { items } = (await res.json()) as {
    items: {
      type: string;
      degree: string;
      institution: string;
      location: string;
      years: string;
      programLine: string;
      logo: { url: string; url2x: string } | null;
    }[];
  };
  expect(items.map((i) => i.degree)).not.toContain(HIDDEN.degree);
  expect(rendered).toEqual(
    items.map((i) => ({
      type: i.type,
      degree: i.degree,
      institutionLine: i.location ? `${i.institution}  ·  ${i.location}` : i.institution,
      programLine: i.programLine,
      years: i.years,
      logoHost: i.logo ? new URL(i.logo.url).host : null,
      logoFile: i.logo ? new URL(i.logo.url).pathname.split("/").pop() : null,
    })),
  );
  // The fixture's shape is what the comparison relies on: two cards, the course ongoing.
  expect(rendered).toHaveLength(2);
  expect(rendered[1]).toMatchObject({ type: "course", years: "2024 – Present" });
});

test("[EDU-064] create, rename, hide and reorder reach / without a redeploy (page loaded before each write)", async ({
  page,
}, info) => {
  once(info);
  await seedPublicEducation(fx!, [figmaEducation()]);
  const { api } = fx!;
  const titles = () => page.locator("#education h3").allTextContents();
  /** Reloads `/` until the titles equal `expected` (bounded): a skipped revalidation keeps the old page. */
  const reloadUntil = async (expected: string[]) => {
    await expect
      .poll(
        async () => {
          await page.reload();
          return titles();
        },
        { timeout: 15_000, intervals: [250, 500, 1000] },
      )
      .toEqual(expected);
  };
  const drawn = figmaEducation().degree;
  await openHome(page);
  expect(await titles()).toEqual([drawn]);

  // Create (at the top, EDU-003).
  const created = await api.post(`${prodOrigin}/api/admin/education`, {
    data: {
      type: "course",
      degree: "Testing Accessibility",
      institution: "Deque University",
      location: "",
      startYear: 2025,
      endYear: 2025,
      result: "",
      logoKey: null,
      visible: true,
    },
  });
  expect(created.status()).toBe(201);
  await reloadUntil(["Testing Accessibility", drawn]);

  // Rename (save).
  let list = await adminEducation(api);
  const course = list.items.find((i) => i.degree === "Testing Accessibility")!;
  const renamed = await api.put(`${prodOrigin}/api/admin/education/${course.id}`, {
    data: {
      education: { ...inputOf(course), degree: "Testing Accessibility II" },
      version: course.version,
    },
  });
  expect(renamed.status()).toBe(200);
  await reloadUntil(["Testing Accessibility II", drawn]);

  // Reorder.
  list = await adminEducation(api);
  const reordered = await api.put(`${prodOrigin}/api/admin/education/order`, {
    data: { ids: [...list.items].reverse().map((i) => i.id), version: list.orderVersion },
  });
  expect(reordered.status()).toBe(200);
  await reloadUntil([drawn, "Testing Accessibility II"]);

  // Hide.
  list = await adminEducation(api);
  const again = list.items.find((i) => i.degree === "Testing Accessibility II")!;
  const hidden = await api.put(`${prodOrigin}/api/admin/education/${again.id}`, {
    data: { education: { ...inputOf(again), visible: false }, version: again.version },
  });
  expect(hidden.status()).toBe(200);
  await reloadUntil([drawn]);
});

test("[EDU-065] /education and /education/<anything> are not routes (404)", async ({
  request,
}, info) => {
  once(info);
  for (const path of ["/education", "/education/x", "/education/bsc-in-computer-science"]) {
    const res = await request.get(`${prodOrigin}${path}`);
    expect(res.status(), path).toBe(404);
  }
});

test("[EDU-086] the home page with the Education section passes axe in Light and Dark", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicEducation(fx!, [figmaEducation()]);
  await openHome(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});

test("[EDU-086] the section is a list of article items; a Bengali institution name renders unclipped", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  const bengali = "বাংলাদেশ প্রকৌশল বিশ্ববিদ্যালয়, ঢাকা (বুয়েট) কম্পিউটার বিজ্ঞান ও প্রকৌশল বিভাগ";
  await seedPublicEducation(fx!, [
    { ...figmaEducation(), degree: "কম্পিউটার বিজ্ঞান ও প্রকৌশলে স্নাতক", institution: bengali },
  ]);
  await openHome(page);
  const list = page.locator("#education ul");
  await expect(list.locator(":scope > li > article")).toHaveCount(1);
  await expect(list.getByRole("heading", { level: 3 })).toHaveText(
    "কম্পিউটার বিজ্ঞান ও প্রকৌশলে স্নাতক",
  );
  const institution = list.locator('[data-slot="education-institution"]');
  await expect(institution).toContainText(bengali);
  for (const name of ["education-institution", "education-title", "education-card"]) {
    const clipped = await list
      .locator(`[data-slot="${name}"]`)
      .evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    expect(clipped, `${name} clipped`).toBe(false);
  }
  // The card holds the wrapped lines: nothing overflows the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  // The years badge text is readable as written.
  await expect(list.locator('[data-slot="education-years"]')).toHaveText("2019 – 2023");
  await revalidateEducationOrder(fx!.api);
});
