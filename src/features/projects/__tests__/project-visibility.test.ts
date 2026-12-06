import { describe, expect, it } from "vitest";
import { categorySlug, projectHost, projectMeta } from "../lib/format";
import {
  hasCaseStudy,
  homeProjects,
  listedProjects,
  nextProject,
  projectCategories,
} from "../lib/visibility";

type P = {
  slug: string;
  featured: boolean;
  showOnHomepage: boolean;
  showCaseStudy: boolean;
  category: string;
};

const p = (slug: string, overrides: Partial<P> = {}): P => ({
  slug,
  featured: false,
  showOnHomepage: true,
  showCaseStudy: true,
  category: "Web apps",
  ...overrides,
});

const slugs = (list: P[]) => list.map((x) => x.slug);

describe("project visibility", () => {
  it("[PRJ-014] the home section shows featured shown projects first, then the rest, each in order, at most 4", () => {
    const list = [
      p("a"),
      p("b", { featured: true }),
      p("c", { featured: true, showOnHomepage: false }),
      p("d"),
      p("e", { featured: true }),
      p("f", { featured: true }),
      p("g", { featured: true }),
      p("h", { featured: true }),
    ];
    // Five shown projects are featured: the first four in order win and nothing unfeatured is shown.
    expect(slugs(homeProjects(list))).toEqual(["b", "e", "f", "g"]);
    expect(
      slugs(homeProjects([p("a"), p("b", { featured: true }), p("c"), p("d"), p("e")])),
    ).toEqual(["b", "a", "c", "d"]);
    expect(homeProjects([])).toEqual([]);
  });

  it("[PRJ-014] /projects lists every shown project in position order; featured is not a sort key", () => {
    const list = [p("a"), p("b", { featured: true }), p("c", { showOnHomepage: false }), p("d")];
    expect(slugs(listedProjects(list))).toEqual(["a", "b", "d"]);
  });

  it("[PRJ-069] a project whose case study is off has no detail page", () => {
    expect(hasCaseStudy(p("a"))).toBe(true);
    expect(hasCaseStudy(p("a", { showCaseStudy: false }))).toBe(false);
  });

  it("[PRJ-068] the next project is the next listed one with a case study; none after the last", () => {
    const list = [
      p("a"),
      p("b", { showCaseStudy: false }),
      p("c", { showOnHomepage: false }),
      p("d"),
      p("e"),
    ];
    expect(nextProject(list, "a")?.slug).toBe("d");
    expect(nextProject(list, "d")?.slug).toBe("e");
    expect(nextProject(list, "e")).toBeNull();
    expect(nextProject(list, "c")).toBeNull();
    expect(nextProject(list, "nope")).toBeNull();
  });

  it("[PRJ-064] filter categories come from the listed projects in first-appearance order and hide under two", () => {
    const list = [
      p("a", { category: "Web apps" }),
      p("b", { category: "Platforms" }),
      p("c", { category: "web apps" }),
      p("d", { category: "Plugins", showOnHomepage: false }),
      p("e", { category: "" }),
    ];
    expect(projectCategories(list)).toEqual([
      { label: "Web apps", slug: "web-apps" },
      { label: "Platforms", slug: "platforms" },
    ]);
    expect(projectCategories([p("a"), p("b")])).toEqual([]);
  });

  it("[PRJ-064] a non-Latin category keeps its chip with a stable URL-safe slug (Bangla, Russian)", () => {
    const bangla = categorySlug("ওয়েব অ্যাপ");
    const russian = categorySlug("Сайты");
    for (const slug of [bangla, russian]) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(bangla).not.toBe(russian);
    // Stable: the same category always gives the same slug, so ?category= round-trips.
    expect(categorySlug("ওয়েব অ্যাপ")).toBe(bangla);
    expect(categorySlug(" Сайты ")).toBe(russian);
    expect(encodeURIComponent(bangla)).toBe(bangla);
    const list = [p("a", { category: "ওয়েব অ্যাপ" }), p("b", { category: "Plugins" })];
    expect(projectCategories(list)).toEqual([
      { label: "ওয়েব অ্যাপ", slug: bangla },
      { label: "Plugins", slug: "plugins" },
    ]);
  });

  it("[PRJ-064] two distinct categories that slug alike get distinct chips; letter case alone does not split one", () => {
    expect(categorySlug("Web-apps")).not.toBe(categorySlug("Web apps"));
    expect(categorySlug("Café")).not.toBe(categorySlug("Cafe"));
    expect(categorySlug("WEB APPS")).toBe(categorySlug("web apps"));
    const list = [
      p("a", { category: "Web apps" }),
      p("b", { category: "Web-apps" }),
      p("c", { category: "Web Apps" }),
    ];
    expect(projectCategories(list).map((c) => c.label)).toEqual(["Web apps", "Web-apps"]);
  });

  it("[PRJ-062] card helpers: host without www, Role · Year meta, category slug", () => {
    expect(projectHost("https://www.skyvoya.com/path")).toBe("skyvoya.com");
    expect(projectHost(null)).toBeNull();
    expect(projectHost("not a url")).toBeNull();
    expect(projectMeta({ role: "Lead engineer", year: 2025 })).toBe("Lead engineer · 2025");
    expect(projectMeta({ role: "", year: null })).toBe("");
    expect(categorySlug("Web apps")).toBe("web-apps");
  });
});
