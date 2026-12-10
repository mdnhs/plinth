import { eq } from "drizzle-orm";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import {
  education,
  experience,
  experienceOrder,
  experienceSlugRedirect,
  profile,
  project,
  projectOrder,
  projectSlugRedirect,
  siteFooter,
  sitePages,
  siteSettings,
  techStackGroups,
  techStackSettings,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import {
  bodyBlockTops,
  headerOffsets,
  pagePublicFigma,
  type PublicPageKey,
} from "../../src/features/pages/components/public/page-public.figma";
import type { Width } from "../../src/features/pages/components/public/site-footer.figma";
import { PUBLIC_FOOTER, PUBLIC_RESUME } from "../fixtures/pages/public";
import { expectMatchesFigma } from "./figma-expect";
import type { E2eTheme } from "./theme";
import {
  deleteBlogPosts,
  E2E_MEDIA_BASE,
  setPageTheme,
  revalidateEducationOrder,
  revalidateExperience,
  revalidateTechStack,
  type PublicFixture,
} from "./experience-public";
import { setContactLayout, setContactSettings } from "./contact-public";
import { revalidateProjects } from "./projects-public";
import { prodOrigin } from "./servers";
import { clearGithubState } from "./github-fixture";

/*
 * Fixtures of the Pages e2e specs (footer, 404): the sample profile ("Alex Rivera"), the sample home sections
 * (Experience, Projects, Tech stack, Education), the sample About / Privacy / Terms pages (public) and the drawn footer
 * (a License link), written straight to the test branch and revalidated through the admin API.
 */

type FooterFields = {
  wordmark: string | null;
  copyrightHolder: string | null;
  licenseLabel: string | null;
  licenseUrl: string | null;
};

/** Saves the footer through the API (revalidates `pages`). */
export async function saveFooter(api: APIRequestContext, fields: FooterFields) {
  const got = await api.get(`${prodOrigin}/api/admin/pages`);
  expect(got.ok(), `GET /api/admin/pages: ${got.status()}`).toBe(true);
  const { footer } = (await got.json()) as { footer: { version: number } };
  const res = await api.put(`${prodOrigin}/api/admin/pages/footer`, {
    data: { ...fields, version: footer.version },
  });
  expect(res.ok(), `PUT /api/admin/pages/footer: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Saves one page through the API (revalidates `pages` when it is or was public; the 404 copy always). */
export async function savePage(
  api: APIRequestContext,
  key: "about" | "privacy" | "terms" | "not_found",
  change: (page: Record<string, unknown>) => Record<string, unknown>,
) {
  const got = await api.get(`${prodOrigin}/api/admin/pages/${key}`);
  expect(got.ok(), `GET /api/admin/pages/${key}: ${got.status()}`).toBe(true);
  const { page } = (await got.json()) as { page: Record<string, unknown> };
  const res = await api.put(`${prodOrigin}/api/admin/pages/${key}`, { data: change(page) });
  expect(res.ok(), `PUT /api/admin/pages/${key}: ${res.status()} ${await res.text()}`).toBe(true);
}

/** The editable fields of a content page from its admin read, plus the version. */
export function contentFields(page: Record<string, unknown>) {
  const { title, intro, body, visible, options, metaTitle, metaDescription, indexed, version } =
    page;
  return {
    title,
    intro,
    body,
    visible,
    ...(page.key === "about" ? { options } : {}),
    metaTitle,
    metaDescription,
    indexed,
    version,
  };
}

/** Saves the 404 copy (`not_found`: title and message). */
export async function saveNotFoundCopy(api: APIRequestContext, title: string, message: string) {
  await savePage(api, "not_found", (page) => ({ title, intro: message, version: page.version }));
}

/** Sets homepage layout entries' visibility through the API (one save; revalidates `homepage-layout`). */
export async function setSectionVisible(
  api: APIRequestContext,
  type: string | string[],
  visible: boolean,
) {
  const types = Array.isArray(type) ? type : [type];
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = (await got.json()) as { sections: { type: string }[]; version: number };
  const sections = layout.sections.map((s) => (types.includes(s.type) ? { ...s, visible } : s));
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()} ${await res.text()}`).toBe(true);
}

/**
 * The public fixture: the samples (profile, home sections, About / Privacy / Terms) with only the sample rows, no
 * 404 copy row, the drawn footer, the media base at `E2E_MEDIA_BASE`, every public read revalidated.
 */
export async function seedPublicPages(fx: PublicFixture) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  await db.delete(education);
  await db.delete(techStackGroups);
  await db.delete(techStackSettings);
  await db.delete(profile);
  await db.delete(sitePages);
  await db.delete(siteFooter);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  await db
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: E2E_MEDIA_BASE,
    })
    .where(eq(siteSettings.id, 1));
  // The drawn navbar and About show a resume (PGS-081): the sample profile has none.
  await db.update(profile).set(PUBLIC_RESUME).where(eq(profile.id, 1));
  await setSectionVisible(api, ["experience", "projects", "stack", "education"], true);
  await revalidateExperience(api);
  await revalidateProjects(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  // Integration (2026-12-08): the sample seed also writes the Blog posts; the Pages fixture keeps the four sections it
  // was drawn and measured with, so the posts go (the Blog section, its navbar and footer links with them).
  await deleteBlogPosts(db, api);
  // Integration (2026-12-08): the sample seed also writes the contact content, so the Messages provider would add a
  // Contact link (PGS-064, MSG-042). The fixture starts without one, as the Pages lane drew and measured it (the
  // Contact page off, the home Let's Talk hidden, written through the API so `contact` and `homepage-layout` are
  // revalidated); the contact tests turn it on with `setContactLink`.
  await setContactLink(api, "none");
  await saveFooter(api, PUBLIC_FOOTER);
  await revalidatePages(api);
}

/**
 * Sets where the Messages contact link provider points (MSG-042): the Contact page (`/contact`), the home Let's Talk
 * section only (`/#contact`) or nowhere (no Contact item, no "Contact me").
 */
export async function setContactLink(api: APIRequestContext, target: "page" | "section" | "none") {
  await setContactSettings(api, { pageVisible: target === "page" });
  await setContactLayout(api, { visible: target === "section" });
}

/** The sample pages are written straight to the table: a 404 copy save revalidates `pages` (it always does). */
export async function revalidatePages(api: APIRequestContext) {
  await savePage(api, "not_found", (page) => ({ title: "", intro: "", version: page.version }));
}

/** The text of a stored rich text document's blocks (headings, paragraphs, list items), as the page renders them. */
export function blockTexts(doc: unknown): string[] {
  const texts: string[] = [];
  const text = (node: { text?: string; content?: unknown[] }): string =>
    node.text ?? (node.content ?? []).map((c) => text(c as { text?: string })).join("");
  const walk = (node: { type?: string; content?: unknown[] }) => {
    if (node.type === "heading" || node.type === "paragraph") texts.push(text(node));
    else for (const child of node.content ?? []) walk(child as { type?: string });
  };
  walk(doc as { content?: unknown[] });
  return texts;
}

/** Leaves no footer row, no pages and no 404 copy behind (the defaults), revalidated. */
export async function clearPublicPages(fx: PublicFixture) {
  const { db, api } = fx;
  await saveFooter(api, {
    wordmark: null,
    copyrightHolder: null,
    licenseLabel: null,
    licenseUrl: null,
  });
  await db.delete(sitePages);
  await savePage(api, "not_found", (page) => ({ title: "", intro: "", version: page.version }));
}

const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

/** The footer's parts on a page. */
export function footerParts(page: Page) {
  return {
    footer: page.getByRole("contentinfo"),
    divider: slot(page, "site-footer-divider"),
    inner: slot(page, "site-footer-inner"),
    wordmark: slot(page, "site-footer-wordmark"),
    lines: slot(page, "site-footer-wordmark-line"),
    nav: slot(page, "site-footer-nav"),
    menu: slot(page, "site-footer-menu"),
    links: page.getByRole("navigation", { name: "Footer" }).getByRole("link"),
    bottomRow: slot(page, "site-footer-bottom-row"),
    bottomInner: slot(page, "site-footer-bottom-inner"),
    bar: slot(page, "site-footer-bar"),
    copyright: slot(page, "site-footer-copyright"),
    legal: page.getByRole("navigation", { name: "Legal" }).getByRole("link"),
    separators: slot(page, "site-footer-legal-separator"),
    backToTop: page.getByRole("link", { name: "Back to top" }),
  };
}

/** Hides the footer rows (not its divider) so a page compares with a frame cut just above the footer (OD-109). */
export async function hideFooterRows(page: Page) {
  await page.addStyleTag({
    content:
      '[data-slot="site-footer-row"], [data-slot="site-footer-bottom-row"] { display: none !important; }',
  });
}

/**
 * Masks over the visible page stripes as plain boxes (no svg inside): masking the stripes themselves would subtract
 * their hatch svgs from the icon count of a row that does not contain them.
 */
export async function stripeBoxMasks(page: Page) {
  const count = await page.evaluate(() => {
    document.querySelectorAll('[data-e2e="stripe-mask"]').forEach((el) => el.remove());
    const strips = [
      ...document.querySelectorAll<HTMLElement>('[data-slot^="page-stripe-"]'),
    ].filter((el) => el.getBoundingClientRect().width > 0);
    for (const strip of strips) {
      const r = strip.getBoundingClientRect();
      const mask = document.createElement("div");
      mask.dataset.e2e = "stripe-mask";
      Object.assign(mask.style, {
        position: "absolute",
        left: `${r.left + window.scrollX}px`,
        top: `${r.top + window.scrollY}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        opacity: "0",
        pointerEvents: "none",
      });
      document.body.append(mask);
    }
    return strips.length;
  });
  return Array.from({ length: count }, (_, i) => page.locator('[data-e2e="stripe-mask"]').nth(i));
}

/**
 * The 390 bottom row compares with Figma's fixed 65px row (`65:4974`, OD-217) only above the drawn overlap: an
 * invisible box over the row's top 65px is the screenshot target, and a second box masks its band from y 41 (the drawn
 * legal row touches the copyright there; ours sits 8 lower and the bar grows). Above it the top rule, the padding and
 * the copyright line (masked as text) are compared. The copyright and the legal row positions are the strict layer's.
 */
export async function bottomRowDrawnBand(page: Page) {
  await page.evaluate(() => {
    document.querySelectorAll('[data-e2e^="bottom-band"]').forEach((el) => el.remove());
    const row = document.querySelector('[data-slot="site-footer-bottom-row"]')!;
    const r = row.getBoundingClientRect();
    const box = (name: string, top: number, height: number) => {
      const el = document.createElement("div");
      el.dataset.e2e = name;
      Object.assign(el.style, {
        position: "absolute",
        left: `${r.left + window.scrollX}px`,
        top: `${r.top + window.scrollY + top}px`,
        width: `${r.width}px`,
        height: `${height}px`,
        opacity: "0",
        pointerEvents: "none",
      });
      document.body.append(el);
    };
    box("bottom-band", 0, 65);
    box("bottom-band-overlap", 41, 24);
  });
  return {
    band: page.locator('[data-e2e="bottom-band"]'),
    overlap: page.locator('[data-e2e="bottom-band-overlap"]'),
  };
}

const slotOf = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

/** The rendered text lines of the page body: headings and paragraphs (list items hold paragraphs). */
export const blockLines = (page: Page) =>
  page.locator('[data-slot="page-rich-text"] [data-slot="rich-text"] :is(h2, h3, p)');

/** The rendered rich text blocks of the page body. */
export const blocks = (page: Page) =>
  page.locator('[data-slot="page-rich-text"] [data-slot="rich-text"] > *');

/** The strict layer of a page header and body (PGS-080, PGS-090, PGS-112). */
export async function strictPage(page: Page, key: PublicPageKey, w: Width, theme: E2eTheme) {
  if (theme.mode !== "light" || theme.accent !== "green")
    await setPageTheme(page, theme.mode, theme.accent);
  const f = pagePublicFigma(key, w);
  await expectMatchesFigma(slotOf(page, "page-header-row"), f.headerRow, theme);
  await expectMatchesFigma(slotOf(page, "page-header-inner"), f.headerInner, theme);
  await expectMatchesFigma(slotOf(page, "page-home-link"), f.homeLink, theme);
  if (key !== "about")
    await expectMatchesFigma(slotOf(page, "page-last-updated"), f.lastUpdated, theme);
  await expectMatchesFigma(slotOf(page, "page-title"), f.title, theme);
  await expectMatchesFigma(slotOf(page, "page-intro"), f.intro, theme);
  await expectMatchesFigma(slotOf(page, "page-header-divider"), f.divider, theme);
  await expectMatchesFigma(slotOf(page, "page-body-row"), f.bodyRow, theme);
  await expectMatchesFigma(slotOf(page, "page-body-inner"), f.bodyInner, theme);
  await expectMatchesFigma(
    slotOf(page, "page-rich-text").locator('[data-slot="rich-text"]'),
    f.richText,
    theme,
  );
  for (const h2 of await slotOf(page, "page-rich-text").locator("h2").all())
    await expectMatchesFigma(h2, f.h2, theme);
  for (const p of await slotOf(page, "page-rich-text")
    .locator(":scope [data-slot='rich-text'] > p")
    .all())
    await expectMatchesFigma(p, f.paragraph, theme);
  for (const ul of await slotOf(page, "page-rich-text").locator("ul").all())
    await expectMatchesFigma(ul, f.list, theme);
}

/** The drawn offsets: the header lines and the top of each rich text block. */
export async function expectPageOffsets(page: Page, key: PublicPageKey, w: Width) {
  const inner = (await slotOf(page, "page-header-inner").boundingBox())!;
  const at = headerOffsets(key, w);
  const pad = w === 390 ? 20 : w >= 1440 ? 33 : 32;
  const lines: [string, number | undefined][] = [
    ["page-home-link", at.home],
    ["page-last-updated", "lastUpdated" in at ? at.lastUpdated : undefined],
    ["page-title", at.title],
    ["page-intro", at.intro],
  ];
  for (const [name, y] of lines) {
    if (y === undefined) continue;
    const box = (await slotOf(page, name).boundingBox())!;
    expect(box.y - inner.y, `${name} y`).toBeCloseTo(y, 0);
    expect(box.x - inner.x, `${name} x`).toBeCloseTo(pad, 0);
  }
  const text = (await slotOf(page, "page-rich-text").boundingBox())!;
  const body = (await slotOf(page, "page-body-inner").boundingBox())!;
  expect(text.y - body.y).toBeCloseTo(40, 0);
  const tops = await blocks(page).evaluateAll((els) => {
    const top = els[0]!.parentElement!.getBoundingClientRect().top;
    return els.map((el) => Math.round(el.getBoundingClientRect().top - top));
  });
  expect(tops).toEqual(bodyBlockTops(key, w));
}
