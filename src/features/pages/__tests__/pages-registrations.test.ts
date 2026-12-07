import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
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
const { pagesMetaDescriptionRule, pagesSeoRows } = await import("../server/seo");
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
      about: row("about", { metaTitle: "About Alex Rivera", metaDescription: "Who I am" }),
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
      },
      {
        path: "/privacy",
        label: "Privacy policy",
        metaTitle: "Privacy Policy",
        metaDescription: "Intro",
        status: "hidden",
        indexed: false,
      },
      // A hidden page keeps its row, so the owner can find it.
      {
        path: "/terms",
        label: "Terms",
        metaTitle: "Terms",
        metaDescription: "Intro",
        status: "hidden",
        indexed: true,
      },
    ]);
  });

  it("[PGS-101] a page without a row has no SEO row; the statuses follow the SEO-026 rules", () => {
    const admin = [
      toAdminPage("about", row("about", { intro: "", metaDescription: null })),
      toAdminPage("privacy", null),
      toAdminPage("terms", row("terms", { title: "T".repeat(61) })),
    ];
    expect(pagesSeoRows(admin).map((r) => [r.path, r.status])).toEqual([
      ["/about", "no_description"],
      ["/terms", "title_too_long"],
    ]);
  });

  it("[PGS-102] public, indexed pages without an effective description are one warning naming them, fixed in the editor", () => {
    const admin = [
      toAdminPage("about", row("about", { intro: "" })),
      toAdminPage("privacy", row("privacy", { intro: "", indexed: false })),
      toAdminPage("terms", row("terms", { intro: "", metaDescription: null })),
    ];
    expect(pagesMetaDescriptionRule(admin)).toEqual({
      id: "pages-meta-description",
      passed: false,
      severity: "warning",
      title: "About and Terms have no meta description",
      detail: "Search results show other text from the page instead.",
      fixHref: "/admin/pages/about",
      fixLabel: "Edit page",
    });
    const one = pagesMetaDescriptionRule([admin[2]!]);
    expect([one.title, one.fixHref]).toEqual([
      "Terms has no meta description",
      "/admin/pages/terms",
    ]);
  });

  it("[PGS-102] a hidden page, an intro or a meta description passes the rule", () => {
    const admin = [
      toAdminPage("about", row("about", { intro: "", visible: false })),
      toAdminPage("privacy", row("privacy", { intro: "", metaDescription: "Desc" })),
      toAdminPage("terms", row("terms")),
    ];
    expect(pagesMetaDescriptionRule(admin).passed).toBe(true);
  });

  it("[PGS-102] the registered rule reports passing and logs when the pages cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    adminReadFails = true;
    const result = await evaluateSeoRules(defaultSiteSettings());
    expect(result.issues.map((issue) => issue.id)).not.toContain("pages-meta-description");
    expect(log).toHaveBeenCalledWith(
      "pages meta description rule could not read pages:",
      expect.any(Error),
    );
    log.mockRestore();
  });

  it("[PGS-102] the registered rule names the pages it finds", async () => {
    register({ about: row("about", { intro: "" }) });
    const result = await evaluateSeoRules(defaultSiteSettings());
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        id: "pages-meta-description",
        title: "About has no meta description",
      }),
    );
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
