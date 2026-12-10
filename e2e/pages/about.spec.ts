import { eq } from "drizzle-orm";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  aboutActionsTop,
  pagePublicFigma,
  RESUME_WIDTH,
} from "../../src/features/pages/components/public/page-public.figma";
import type { Width } from "../../src/features/pages/components/public/site-footer.figma";
import { TECH_ROWS } from "../../src/features/tech-stack/components/public/tech-stack-public.figma";
import { profile } from "../../src/server/db/schema";
import { SAMPLE_PAGES, SAMPLE_PROFILE } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { PUBLIC_RESUME } from "../fixtures/pages/public";
import { e2eDbLock } from "../support/db-lock";
import {
  figmaEducation,
  seedPublicEducation,
  setStructuredData,
} from "../support/education-public";
import {
  E2E_MEDIA_BASE,
  figmaRoles,
  HOME_INTRO,
  openFixture,
  revalidateExperience,
  seedPublicExperience,
  serveE2eMedia,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  blockLines,
  blockTexts,
  clearPublicPages,
  contentFields,
  expectPageOffsets,
  footerParts,
  revalidatePages,
  savePage,
  seedPublicPages,
  setSectionVisible,
  strictPage,
  stripeBoxMasks,
} from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { seedPublicStack, serveStackLogos } from "../support/tech-stack-public";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * `/about` (PGS-072, PGS-080..PGS-083, PGS-103, PGS-112) against the production server on the test branch: the Figma
 * header, body and section rows at the four widths (strict and pixel layers) with the sample About page, and the data,
 * status, head and structured-data rules once at 1440.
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
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };
const ABOUT = SAMPLE_PAGES.find((p) => p.key === "about")!;

test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await setStructuredData(fx.api, true).catch(() => {});
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

test.beforeEach(() => {
  test.skip(!!notReady, notReady);
});

let dirty = true;
async function fresh() {
  if (!dirty) return;
  await seedPublicPages(fx!);
  await setStructuredData(fx!.api, true);
  dirty = false;
}
const changes = () => {
  dirty = true;
};

const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
const sectionIds = (page: Page) =>
  page.locator("main > section").evaluateAll((els) => els.map((el) => el.id));

async function open(page: Page, path = "/about", media = true) {
  // The Tech Stack test answers the media base with the logos itself (a later route would win over it).
  if (media) await serveE2eMedia(page);
  const res = await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  return res;
}

async function eventually(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await check();
  }).toPass({ timeout: 30_000 });
}

async function strictAbout(page: Page, w: Width, theme: E2eTheme) {
  await strictPage(page, "about", w, theme);
  const f = pagePublicFigma("about", w);
  await expectMatchesFigma(slot(page, "about-actions"), f.actions, theme);
  await expectMatchesFigma(slot(page, "about-resume"), f.resume, theme);
  const resume = (await slot(page, "about-resume").boundingBox())!;
  expect(Math.abs(resume.width - RESUME_WIDTH), "Download resume width").toBeLessThanOrEqual(1);
}

test("[PGS-080] /about matches the Figma rows at each width (strict layer, Light) with the drawn offsets and section order", async ({
  page,
}, info) => {
  await fresh();
  const res = await open(page);
  expect(res!.status()).toBe(200);
  const w = widthOf(info);
  await strictAbout(page, w, light);
  await expectPageOffsets(page, "about", w);
  const body = (await slot(page, "page-body-inner").boundingBox())!;
  const actions = (await slot(page, "about-actions").boundingBox())!;
  expect(actions.y - body.y).toBeCloseTo(aboutActionsTop(w), 0);
  // Drawn order: Experience, Education, Tech Stack (no Projects on About), each after its own hatch divider.
  expect(await sectionIds(page)).toEqual(["experience", "education", "stack"]);
  await expect(page.locator("#projects")).toHaveCount(0);
  await expect(footerParts(page).footer).toHaveCount(1);
});

test("[PGS-112] /about passes the strict layer in Dark and the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "Dark and violet at 1440 and 390");
  await fresh();
  await open(page);
  await strictAbout(page, w, dark);
  await strictAbout(page, w, violet);
});

test("[PGS-080] the About header and body match the Figma pixels (the drawn Contact me masked)", async ({
  page,
}, info) => {
  await fresh();
  await open(page);
  const w = widthOf(info);
  await expectScreenshotMatchesFigma(slot(page, "page-header-row"), "pages-about-header", {
    maskElements: [...(await stripeBoxMasks(page))],
  });
  // Figma draws "Contact me" (Ghost, 128 x 38 at x 176, y 8 of the actions); it has no provider on this branch
  // (PGS-064), so its box is masked. Download resume is compared.
  await page.evaluate(
    ({ top, pad }) => {
      const inner = document
        .querySelector('[data-slot="page-body-inner"]')!
        .getBoundingClientRect();
      const mask = document.createElement("div");
      mask.dataset.e2e = "about-contact-mask";
      Object.assign(mask.style, {
        position: "absolute",
        left: `${inner.left + pad + 176 + window.scrollX}px`,
        top: `${inner.top + top + 8 + window.scrollY}px`,
        width: "128px",
        height: "38px",
        opacity: "0",
        pointerEvents: "none",
      });
      document.body.append(mask);
    },
    { top: aboutActionsTop(w), pad: w === 390 ? 20 : w >= 1440 ? 33 : 32 },
  );
  await expectScreenshotMatchesFigma(slot(page, "page-body-row"), "pages-about-body", {
    maskElements: [
      page.locator('[data-e2e="about-contact-mask"]'),
      ...(await stripeBoxMasks(page)),
    ],
    // The 16px arrow-right-02 of Download resume.
    iconBudget: 20,
  });
});

test("[PGS-080] the About Experience section matches the Figma pixels (the home section, with its fixture)", async ({
  page,
}) => {
  changes();
  await seedPublicExperience(fx!, figmaRoles("card"), HOME_INTRO);
  await revalidatePages(fx!.api);
  await open(page);
  await expectScreenshotMatchesFigma(page.locator("#experience"), "pages-about-experience", {
    maskImages: true,
    maskElements: [
      page.locator('#experience [data-slot="rich-text"] ul').first(),
      ...(await slot(page, "experience-tags").all()),
      ...(await stripeBoxMasks(page)),
    ],
    cornerCap: 28,
    iconBudget: 20,
  });
});

test("[PGS-080] the About Education section matches the Figma pixels (the home section, with its fixture)", async ({
  page,
}) => {
  changes();
  await seedPublicEducation(fx!, [figmaEducation()]);
  await revalidatePages(fx!.api);
  await open(page);
  await expectScreenshotMatchesFigma(page.locator("#education"), "pages-about-education", {
    maskImages: true,
    maskElements: [...(await stripeBoxMasks(page))],
    cornerCap: 28,
  });
});

test("[PGS-080] the About Tech Stack section matches the Figma pixels (the home section, with its fixture)", async ({
  page,
}, info) => {
  changes();
  await seedPublicStack(fx!);
  await revalidatePages(fx!.api);
  await serveStackLogos(page);
  await open(page, "/about", false);
  const later = [];
  for (const el of await page.locator('#stack [data-slot="tech-pill"]').all()) {
    const offset = await el.evaluate(
      (li) => li.getBoundingClientRect().left - li.parentElement!.getBoundingClientRect().left,
    );
    if (offset > 0.5) later.push(el);
  }
  await expectScreenshotMatchesFigma(page.locator("#stack"), "pages-about-stack", {
    maskElements: [...(await stripeBoxMasks(page)), ...later],
    // As the home section (TEC-061): two sub-pixel 38px columns per pill row (docs/testing.md).
    extraBudget: 2 * 38 * TECH_ROWS[widthOf(info)].flat().length,
  });
});

test("[PGS-080] a section switched off on About, or hidden on the home page, is left out", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await savePage(fx!.api, "about", (pg) => ({
    ...contentFields(pg),
    options: { showExperience: true, showEducation: false, showStack: true },
  }));
  await eventually(page, "/about", async () => {
    expect(await sectionIds(page)).toEqual(["experience", "stack"]);
  });
  await setSectionVisible(fx!.api, "stack", false);
  await eventually(page, "/about", async () => {
    expect(await sectionIds(page)).toEqual(["experience"]);
  });
  // With no section shown the body is followed by the footer's divider.
  await setSectionVisible(fx!.api, "experience", false);
  await eventually(page, "/about", async () => {
    expect(await sectionIds(page)).toEqual([]);
    const body = (await slot(page, "page-body-row").boundingBox())!;
    const divider = (await footerParts(page).divider.boundingBox())!;
    expect(divider.y).toBeCloseTo(body.y + body.height, 0);
  });
  await setSectionVisible(fx!.api, ["experience", "stack"], true);
});

test("[PGS-081] Download resume opens the PDF in a new tab; without a contact link only it shows; without a resume the row is gone", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page);
  const resume = page.getByRole("link", { name: "Download resume (PDF, opens in a new tab)" });
  await expect(resume).toHaveAttribute("href", `${E2E_MEDIA_BASE}/${PUBLIC_RESUME.resumeKey}`);
  await expect(resume).toHaveAttribute("target", "_blank");
  await expect(resume).toHaveAttribute("rel", /noopener/);
  await expect(page.getByRole("link", { name: "Contact me" })).toHaveCount(0);
  // Resume only: the strict Outline look, alone at the start of the row.
  await expectMatchesFigma(resume, pagePublicFigma("about", 1440).resume, light);
  await fx!.db
    .update(profile)
    .set({ resumeKey: null, resumeFileName: null })
    .where(eq(profile.id, 1));
  await revalidateExperience(fx!.api);
  await eventually(page, "/about", async () => {
    await expect(slot(page, "about-actions")).toHaveCount(0);
  });
  // The body text stays.
  await expect(blockLines(page)).toHaveText(blockTexts(ABOUT.body));
});

test("[PGS-082] the body uses the page typography; without body text the rich text is left out, and without actions the body row too", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page);
  await expect(slot(page, "page-rich-text").locator('[data-slot="rich-text"]')).toHaveAttribute(
    "data-variant",
    "page",
  );
  await expect(blockLines(page)).toHaveText(blockTexts(ABOUT.body));
  await savePage(fx!.api, "about", (pg) => ({ ...contentFields(pg), body: null }));
  await eventually(page, "/about", async () => {
    await expect(slot(page, "page-rich-text")).toHaveCount(0);
  });
  // The actions keep the body row: padding 40 / 48 and the actions at its top.
  const f = pagePublicFigma("about", 1440);
  await expectMatchesFigma(
    slot(page, "page-body-inner"),
    { padding: f.bodyInner.padding, gap: 18 },
    light,
  );
  await expect(slot(page, "about-actions")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ABOUT.title);
  await fx!.db.update(profile).set({ resumeKey: null }).where(eq(profile.id, 1));
  await revalidateExperience(fx!.api);
  await eventually(page, "/about", async () => {
    await expect(slot(page, "page-body-row")).toHaveCount(0);
    await expect(slot(page, "page-header-divider")).toHaveCount(0);
  });
  // The sections follow the header directly, each after its own divider.
  expect(await sectionIds(page)).toEqual(["experience", "education", "stack"]);
});

test("[PGS-083] the About head: title, description, canonical, and noindex while In Google is off", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page);
  await expect(page).toHaveTitle(/^About/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", ABOUT.intro);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/about$/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await savePage(fx!.api, "about", (pg) => ({
    ...contentFields(pg),
    metaTitle: "About Alex",
    metaDescription: "Who builds this site.",
    indexed: false,
  }));
  await eventually(page, "/about", async () => {
    await expect(page).toHaveTitle(/^About Alex/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Who builds this site.",
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test("[PGS-103] /about renders one ProfilePage JSON-LD for the owner, and none with Structured data off", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await open(page);
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(1);
  const data = JSON.parse((await scripts.first().textContent())!) as {
    "@type": string;
    mainEntity: {
      "@type": string;
      name: string;
      jobTitle?: string;
      url: string;
      sameAs?: string[];
    };
  };
  expect(data["@type"]).toBe("ProfilePage");
  expect(data.mainEntity["@type"]).toBe("Person");
  expect(data.mainEntity.name).toBe(SAMPLE_PROFILE.fullName);
  if (SAMPLE_PROFILE.headline) expect(data.mainEntity.jobTitle).toBe(SAMPLE_PROFILE.headline);
  expect(data.mainEntity.url).toBe(`${prodOrigin}/`);
  for (const url of data.mainEntity.sameAs ?? []) expect(url).toMatch(/^https?:\/\//);
  await setStructuredData(fx!.api, false);
  await eventually(page, "/about", async () => {
    await expect(scripts).toHaveCount(0);
  });
  await setStructuredData(fx!.api, true);
});

test("[PGS-072] hiding the cached About answers 404 on the next request; showing it answers 200 again", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  expect((await open(page))!.status()).toBe(200);
  await savePage(fx!.api, "about", (pg) => ({ ...contentFields(pg), visible: false }));
  const hidden = await page.goto("/about");
  expect(hidden!.status()).toBe(404);
  await expect(slot(page, "not-found-title")).toBeVisible();
  // No JSON-LD and no footer "About" link for a hidden page (PGS-008 consumers).
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await eventually(page, "/nope-about", async () => {
    await expect(footerParts(page).links.filter({ hasText: "About" })).toHaveCount(0);
  });
  await savePage(fx!.api, "about", (pg) => ({ ...contentFields(pg), visible: true }));
  expect((await page.goto("/about"))!.status()).toBe(200);
  await eventually(page, "/about", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ABOUT.title);
  });
});

test("[PGS-070] a hidden /about answers HTTP 404 with the drawn 404 page and noindex", async ({
  page,
}, info) => {
  only(info, 1440);
  await fresh();
  changes();
  await savePage(fx!.api, "about", (pg) => ({ ...contentFields(pg), visible: false }));
  const res = await open(page);
  expect(res!.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page wandered off.");
  await expect(slot(page, "home-top-bar")).toHaveCount(1);
  await expect(footerParts(page).footer).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page).toHaveTitle(/^Page not found/);
});
