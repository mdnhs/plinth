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
import { PUBLIC_FOOTER } from "../fixtures/pages/public";
import {
  E2E_MEDIA_BASE,
  revalidateEducationOrder,
  revalidateExperience,
  revalidateTechStack,
  type PublicFixture,
} from "./experience-public";
import { revalidateProjects } from "./projects-public";
import { prodOrigin } from "./servers";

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
  await db
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: E2E_MEDIA_BASE,
    })
    .where(eq(siteSettings.id, 1));
  await setSectionVisible(api, ["experience", "projects", "stack", "education"], true);
  await revalidateExperience(api);
  await revalidateProjects(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await saveFooter(api, PUBLIC_FOOTER);
  // The sample pages were written straight to the table: a save revalidates `pages` (the 404 copy always does).
  await savePage(api, "not_found", (page) => ({ title: "", intro: "", version: page.version }));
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
