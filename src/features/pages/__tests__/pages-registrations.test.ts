import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RenderedSection } from "@/features/sections";
import type { PageRow } from "../server/queries";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

// The real visibility module, watched: every consumer must decide through it (PGS-008).
const visibility = vi.hoisted(() => ({ calls: 0 }));
vi.mock("../lib/visibility", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/visibility")>();
  return {
    ...actual,
    isPagePublic: (page: Parameters<typeof actual.isPagePublic>[0]) => {
      visibility.calls += 1;
      return actual.isPagePublic(page);
    },
  };
});

const { buildSitemap, buildSeoPages, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const { registerPagesHooks } = await import("../server/registrations");
const { toAdminPage, toPublicPage } = await import("../server/queries");
const { pageMetaDescriptionRule, pagesSeoRows } = await import("../server/seo");
const { buildFooterView } = await import("../server/footer");
const { readFooterView } = await import("../server/service");
const { getContactHref, registerContactLink } = await import("../server/contact-link");

const SITE = "https://alexrivera.dev";
const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

function row(key: PageRow["key"], over: Partial<PageRow> = {}): PageRow {
  return {
    key,
    title: key === "about" ? "About" : key === "privacy" ? "Privacy Policy" : "Terms",
    intro: "Intro",
    body: doc("Text"),
    bodyText: "Text",
    visible: true,
    options: null,
    metaTitle: null,
    metaDescription: null,
    indexed: true,
    contentUpdatedAt: new Date("2026-11-24T12:00:00Z"),
    version: 1,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-24T12:00:00Z"),
    ...over,
  };
}

type Rows = Partial<Record<"about" | "privacy" | "terms", PageRow>>;

/** The stored rows the registered hooks read; each test sets its own. */
let rows: Rows = {};
let adminReadFails = false;

// Registered once (the registries only add): the public read applies the visibility rule as the cached read does.
registerPagesHooks({
  readPublic: async (key) => toPublicPage(key, rows[key] ?? null, null),
  readAdmin: async () => {
    if (adminReadFails) throw new Error("db down");
    return (["about", "privacy", "terms", "not_found"] as const).map((key) =>
      toAdminPage(key, key === "not_found" ? null : (rows[key] ?? null)),
    );
  },
  referencesKey: async () => false,
});

function register(next: Rows) {
  rows = next;
}

afterEach(() => {
  rows = {};
  adminReadFails = false;
  registerContactLink(null);
  visibility.calls = 0;
});

describe("pages registrations", () => {
  it("[PGS-100] the sitemap lists public, indexed pages with their content date, through the visibility rule", async () => {
    register({
      about: row("about"),
      privacy: row("privacy", { indexed: false }),
      terms: row("terms", { contentUpdatedAt: new Date("2026-12-01T00:00:00Z") }),
    });
    const sitemap = await buildSitemap(SITE);
    expect(sitemap).toEqual([
      { url: SITE },
      { url: `${SITE}/about`, lastModified: new Date("2026-11-24T12:00:00Z") },
      { url: `${SITE}/terms`, lastModified: new Date("2026-12-01T00:00:00Z") },
    ]);
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[PGS-100] a hidden or empty page is never in the sitemap", async () => {
    register({
      about: row("about", { visible: false }),
      privacy: row("privacy", { body: { type: "doc", content: [{ type: "paragraph" }] } }),
      terms: row("terms", { body: null }),
    });
    expect((await buildSitemap(SITE)).map((entry) => entry.url)).toEqual([SITE]);
  });

  it("[PGS-101] the SEO card lists About, Privacy policy and Terms after Home with their meter values and statuses", async () => {
    register({
      about: row("about", {
        metaTitle: "About Alex Rivera",
        metaDescription: "Who I am",
        version: 3,
      }),
      privacy: row("privacy", { indexed: false }),
      terms: row("terms", { visible: false }),
    });
    const pages = await buildSeoPages(defaultSiteSettings());
    expect(pages.map((p) => p.label)).toEqual(["Home", "About", "Privacy policy", "Terms"]);
    expect(pages.slice(1)).toEqual([
      {
        path: "/about",
        label: "About",
        metaTitle: "About Alex Rivera",
        metaDescription: "Who I am",
        status: "good",
        indexed: true,
        editHref: "/admin/pages/about",
        indexedSwitch: { href: "/api/admin/pages/about/indexed", version: 3 },
      },
      {
        path: "/privacy",
        label: "Privacy policy",
        metaTitle: "Privacy Policy",
        metaDescription: "Intro",
        status: "hidden",
        indexed: false,
        editHref: "/admin/pages/privacy",
        indexedSwitch: { href: "/api/admin/pages/privacy/indexed", version: 1 },
      },
      // A hidden page keeps its row, so the owner can find it.
      {
        path: "/terms",
        label: "Terms",
        metaTitle: "Terms",
        metaDescription: "Intro",
        status: "hidden",
        indexed: true,
        editHref: "/admin/pages/terms",
        indexedSwitch: { href: "/api/admin/pages/terms/indexed", version: 1 },
      },
    ]);
  });

  it("[PGS-101] a page without a row has no SEO row; the statuses follow the SEO-026 rules", () => {
    const admin = [
      toAdminPage("about", row("about", { intro: "", metaDescription: null })),
      toAdminPage("privacy", null),
      toAdminPage("terms", row("terms", { title: "T".repeat(61) })),
    ];
    expect(pagesSeoRows(admin, { indexingEnabled: true }).map((r) => [r.path, r.status])).toEqual([
      ["/about", "no_description"],
      ["/terms", "title_too_long"],
    ]);
  });

  it("[PGS-101] with the site-wide indexing off every page row reads hidden, as the Home row", async () => {
    register({ about: row("about"), privacy: row("privacy"), terms: row("terms") });
    const settings = defaultSiteSettings();
    const off = { ...settings, seo: { ...settings.seo, indexingEnabled: false } };
    const pages = await buildSeoPages(off);
    expect(pages.map((p) => [p.label, p.status, p.indexed])).toEqual([
      ["Home", "hidden", false],
      ["About", "hidden", true],
      ["Privacy policy", "hidden", true],
      ["Terms", "hidden", true],
    ]);
  });

  it("[PGS-102] each public, indexed page without an effective description is its own warning row with its own fix link", async () => {
    register({
      about: row("about", { intro: "" }),
      privacy: row("privacy", { intro: "", indexed: false }),
      terms: row("terms", { intro: "", metaDescription: null }),
    });
    const result = await evaluateSeoRules(defaultSiteSettings());
    const pageIssues = result.issues.filter((issue) =>
      issue.id.startsWith("pages-meta-description"),
    );
    expect(pageIssues).toEqual([
      {
        id: "pages-meta-description:about",
        severity: "warning",
        title: "About has no meta description",
        detail: "Search results show other text from the page instead.",
        fixHref: "/admin/pages/about",
        fixLabel: "Edit page",
      },
      {
        id: "pages-meta-description:terms",
        severity: "warning",
        title: "Terms has no meta description",
        detail: "Search results show other text from the page instead.",
        fixHref: "/admin/pages/terms",
        fixLabel: "Edit page",
      },
    ]);
  });

  it("[PGS-102] a hidden page, a page without a row, an intro, a meta description or the site-wide indexing off passes", () => {
    const on = { indexingEnabled: true };
    const hidden = toAdminPage("about", row("about", { intro: "", visible: false }));
    expect(pageMetaDescriptionRule("about", hidden, on).passed).toBe(true);
    expect(pageMetaDescriptionRule("terms", undefined, on).passed).toBe(true);
    const described = toAdminPage(
      "privacy",
      row("privacy", { intro: "", metaDescription: "Desc" }),
    );
    expect(pageMetaDescriptionRule("privacy", described, on).passed).toBe(true);
    expect(pageMetaDescriptionRule("terms", toAdminPage("terms", row("terms")), on).passed).toBe(
      true,
    );
    const empty = toAdminPage("terms", row("terms", { intro: "" }));
    expect(pageMetaDescriptionRule("terms", empty, on).passed).toBe(false);
    expect(pageMetaDescriptionRule("terms", empty, { indexingEnabled: false }).passed).toBe(true);
  });

  it("[PGS-102] the registered rules report passing and log when the pages cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    register({ about: row("about", { intro: "" }) });
    adminReadFails = true;
    const result = await evaluateSeoRules(defaultSiteSettings());
    expect(result.issues.some((issue) => issue.id.startsWith("pages-meta-description"))).toBe(
      false,
    );
    expect(log).toHaveBeenCalledWith(
      "pages meta description rule could not read pages:",
      expect.any(Error),
    );
    log.mockRestore();
  });

  it("[PGS-064] without a registered provider the contact href is null", async () => {
    expect(await getContactHref()).toBeNull();
  });

  it("[PGS-064] a registered provider gives the href; a failing one is logged and counts as none", async () => {
    registerContactLink(async () => "/#contact");
    expect(await getContactHref()).toBe("/#contact");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerContactLink(async () => {
      throw new Error("down");
    });
    expect(await getContactHref()).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    registerContactLink(async () => "  ");
    expect(await getContactHref()).toBeNull();
  });

  it("[PGS-064] the footer menu ends with Contact only while the provider answers", async () => {
    const read = (contactHref: string | null) =>
      readFooterView({
        readFooter: async () => ({
          wordmark: null,
          copyrightHolder: null,
          licenseLabel: null,
          licenseUrl: null,
        }),
        readFullName: async () => "Alex Rivera",
        readSiteTitle: async () => "Site",
        readSections: async () => [{ id: "experience", label: "Experience" }],
        readPage: async () => null,
        readContactHref: async () => contactHref,
      });
    expect((await read(null)).links.map((l) => l.id)).toEqual(["experience"]);
    expect((await read("/#contact")).links.at(-1)).toEqual({
      id: "contact",
      label: "Contact",
      href: "/#contact",
    });
  });

  it("[PGS-002] the footer view has the wordmark lines, the section menu, the copyright and the legal links", () => {
    const view = buildFooterView({
      footer: {
        wordmark: null,
        copyrightHolder: null,
        licenseLabel: null,
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      },
      fullName: "Alex Rivera",
      siteTitle: "Site",
      sections: [
        { id: "experience", label: "Experience" },
        { id: "stack", label: "Stack" },
      ],
      public: { about: true, privacy: true, terms: false },
      contactHref: null,
      year: 2026,
    });
    expect(view).toEqual({
      wordmark: ["Alex", "Rivera"],
      links: [
        { id: "experience", label: "Experience", href: "/#experience" },
        { id: "stack", label: "Stack", href: "/#stack" },
        { id: "about", label: "About", href: "/about" },
      ],
      copyright: "© 2026 Alex Rivera.",
      legal: [
        {
          id: "license",
          label: "License",
          href: "https://creativecommons.org/licenses/by/4.0/",
        },
        { id: "privacy", label: "Privacy Policy", href: "/privacy" },
      ],
    });
  });

  it("[TST-027] the footer menu leaves out a rendered section with inNav: false (Testimonials)", () => {
    const view = buildFooterView({
      footer: { wordmark: null, copyrightHolder: null, licenseLabel: null, licenseUrl: null },
      fullName: "Alex Rivera",
      siteTitle: "Site",
      sections: [
        { id: "projects", label: "Projects" },
        { id: "testimonials", label: "Testimonials" },
        { id: "stack", label: "Stack" },
      ],
      public: { about: false, privacy: false, terms: false },
      contactHref: null,
      year: 2026,
    });
    expect(view.links.map((link) => link.id)).toEqual(["projects", "stack"]);
  });

  it("[PGS-064] a rendered section `contact` and a provider give exactly one Contact, last, with unique keys", () => {
    const input = {
      footer: { wordmark: null, copyrightHolder: null, licenseLabel: null, licenseUrl: null },
      fullName: "Alex Rivera",
      siteTitle: "Site",
      // `contact` (and `lets-talk` below) are not section types on this branch yet: the Messages lane adds `contact`.
      sections: [
        { id: "experience", label: "Experience" },
        { id: "contact", label: "Contact" },
        { id: "education", label: "Education" },
      ] as unknown as RenderedSection[],
      public: { about: true, privacy: false, terms: false },
      year: 2026,
    };
    const withProvider = buildFooterView({ ...input, contactHref: "/#contact" });
    expect(withProvider.links).toEqual([
      { id: "experience", label: "Experience", href: "/#experience" },
      { id: "education", label: "Education", href: "/#education" },
      { id: "about", label: "About", href: "/about" },
      { id: "contact", label: "Contact", href: "/#contact" },
    ]);
    const ids = withProvider.links.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    // A provider pointing at a contact page also replaces a section linked at the same anchor.
    const page = buildFooterView({
      ...input,
      sections: [
        ...input.sections,
        { id: "lets-talk", label: "Let's talk" } as unknown as RenderedSection,
      ],
      contactHref: "/#lets-talk",
    });
    expect(page.links.map((l) => l.id)).toEqual(["experience", "education", "about", "contact"]);
    // Without a provider the footer has no Contact (PGS-064), even with the section rendered.
    expect(buildFooterView({ ...input, contactHref: null }).links.map((l) => l.id)).toEqual([
      "experience",
      "education",
      "about",
    ]);
  });

  it("[PGS-002] the footer view uses the overrides first, then the site title without a profile", () => {
    const view = buildFooterView({
      footer: {
        wordmark: "Studio\nRivera",
        copyrightHolder: "Rivera Ltd.",
        licenseLabel: "CC BY 4.0",
        licenseUrl: "/license",
      },
      fullName: null,
      siteTitle: "Plinth Studio",
      sections: [],
      public: { about: false, privacy: false, terms: false },
      contactHref: null,
      year: 2027,
    });
    expect(view).toEqual({
      wordmark: ["Studio", "Rivera"],
      links: [],
      copyright: "© 2027 Rivera Ltd.",
      legal: [{ id: "license", label: "CC BY 4.0", href: "/license" }],
    });
    const bare = buildFooterView({
      footer: { wordmark: null, copyrightHolder: null, licenseLabel: null, licenseUrl: null },
      fullName: null,
      siteTitle: "Plinth Studio",
      sections: [],
      public: { about: false, privacy: false, terms: false },
      contactHref: null,
      year: 2026,
    });
    expect([bare.wordmark, bare.copyright, bare.legal]).toEqual([
      ["Plinth", "Studio"],
      "© 2026 Plinth Studio.",
      [],
    ]);
  });

  it("[PGS-008] the footer legal links and the About link come only from public pages (the visibility rule)", async () => {
    const rows: Rows = {
      about: row("about", { visible: false }),
      privacy: row("privacy"),
      terms: row("terms", { body: null }),
    };
    const view = await readFooterView({
      readFooter: async () => ({
        wordmark: null,
        copyrightHolder: null,
        licenseLabel: null,
        licenseUrl: null,
      }),
      readFullName: async () => "Alex Rivera",
      readSiteTitle: async () => "Site",
      readSections: async () => [],
      readPage: async (key) => toPublicPage(key, rows[key] ?? null, null),
      readContactHref: async () => null,
      now: () => new Date("2026-12-31T23:59:59Z"),
    });
    expect(view.links).toEqual([]);
    expect(view.legal.map((l) => l.id)).toEqual(["privacy"]);
    expect(view.copyright).toBe("© 2026 Alex Rivera.");
    expect(visibility.calls).toBeGreaterThan(0);
  });
});

describe("pages integrations left out", () => {
  it("[PGS-104] the pages feature registers no section summary, nav count or Overview source", () => {
    const root = join(__dirname, "..");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
    const source = walk(root)
      .filter((file) => /\.(ts|tsx)$/.test(file) && !file.includes("__tests__"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    for (const registry of [
      "registerSectionSummary",
      "registerSectionPresence",
      "registerAdminNavCount",
      "registerOverviewSource",
    ]) {
      expect(source, registry).not.toContain(registry);
    }
  });
});
