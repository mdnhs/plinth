import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildRobots, resolveRobots } from "../server/robots";
import {
  buildSitemap,
  clearSitemapSourcesForTests,
  resolveSitemap,
  registerSitemapSource,
  staticSitemapPaths,
} from "../server/sitemap-registry";

const base = "https://alex.example";

beforeEach(() => clearSitemapSourcesForTests());

describe("sitemap", () => {
  it("[SEO-003] lists the home page and the static pages as absolute URLs", async () => {
    const entries = await buildSitemap(base);
    expect(staticSitemapPaths).toContain("/");
    expect(entries.map((e) => e.url)).toEqual(
      staticSitemapPaths.map((p) => (p === "/" ? base : base + p)),
    );
    for (const e of entries) expect(e.url).toMatch(/^https:\/\/alex\.example(\/|$)/);
  });

  it("[SEO-003] includes every registered source, normalized and de-duplicated", async () => {
    const lastModified = new Date("2026-11-01T00:00:00Z");
    registerSitemapSource(async () => [
      { path: "/projects/alpha/", lastModified },
      { path: "/projects/beta?x=1" },
    ]);
    registerSitemapSource(async () => [{ path: "/" }, { path: "/projects/alpha" }]);
    const entries = await buildSitemap(base);
    const urls = entries.map((e) => e.url);
    expect(urls).toEqual([
      "https://alex.example",
      "https://alex.example/projects/alpha",
      "https://alex.example/projects/beta",
    ]);
    expect(entries.find((e) => e.url.endsWith("/alpha"))?.lastModified).toEqual(lastModified);
  });

  it("[SEO-003] a source path outside the site is dropped and logged, never listed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerSitemapSource(async () => [{ path: "//evil.example/x" }, { path: "/ok" }]);
    const urls = (await buildSitemap(base)).map((e) => e.url);
    expect(urls).toEqual(["https://alex.example", "https://alex.example/ok"]);
    expect(urls.join(" ")).not.toContain("evil");
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("[SEO-003] one failing source is logged and does not take down the sitemap", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerSitemapSource(async () => {
      throw new Error("db down");
    });
    registerSitemapSource(async () => [{ path: "/projects" }]);
    const urls = (await buildSitemap(base)).map((e) => e.url);
    expect(urls).toEqual(["https://alex.example", "https://alex.example/projects"]);
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain("sitemap source failed");
    log.mockRestore();
  });
});

describe("robots", () => {
  it("[SEO-004] allows the site, disallows /admin, /api and /dev, and points to the sitemap", () => {
    expect(buildRobots(base)).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dev"] },
      sitemap: "https://alex.example/sitemap.xml",
    });
  });
});

describe("settings read failures", () => {
  const failing = async () => {
    throw new Error("db down");
  };
  const seo = (indexingEnabled: boolean, sitemapEnabled: boolean) => async () => ({
    seo: { indexingEnabled, sitemapEnabled },
  });

  it("[SEO-003] the sitemap falls back to the static entries and logs when settings cannot be read", async () => {
    registerSitemapSource(async () => [{ path: "/projects" }]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const urls = (await resolveSitemap(base, failing)).map((e) => e.url);
    expect(urls).toEqual(staticSitemapPaths.map((p) => (p === "/" ? base : base + p)));
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
    expect((await resolveSitemap(base, seo(true, false))).length).toBe(0);
    expect((await resolveSitemap(base, seo(true, true))).map((e) => e.url)).toContain(
      `${base}/projects`,
    );
  });

  it("[SEO-004] robots falls back to a conservative disallow-all and logs when settings cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await resolveRobots(base, failing)).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
    expect(await resolveRobots(base, seo(true, true))).toEqual(buildRobots(base));
    expect(await resolveRobots(base, seo(false, true))).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
  });
});

describe("Next prerender aborts (SEO-032)", () => {
  const abort = () =>
    Object.assign(new Error('"use cache" called after prerender ended'), {
      digest: "HANGING_PROMISE_REJECTION",
    });

  it("[SEO-032] a sitemap source's prerender abort propagates and is not logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerSitemapSource(() => Promise.reject(abort()));
    await expect(buildSitemap(base)).rejects.toMatchObject({ digest: "HANGING_PROMISE_REJECTION" });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("[SEO-032] a prerender abort while reading settings propagates from sitemap and robots", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(resolveSitemap(base, () => Promise.reject(abort()))).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    await expect(resolveRobots(base, () => Promise.reject(abort()))).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
