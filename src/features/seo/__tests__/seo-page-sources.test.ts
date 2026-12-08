import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSiteSettings } from "@/features/site-settings";
import {
  buildSeoPages,
  clearSeoPageSourcesForTests,
  registerSeoPageSource,
  type SeoPageRow,
} from "../server/seo-check";

const row = (path: string, label: string): SeoPageRow => ({
  path,
  label,
  metaTitle: label,
  metaDescription: "",
  status: "good",
  indexed: true,
});

afterEach(() => {
  clearSeoPageSourcesForTests();
  vi.restoreAllMocks();
});

describe("SEO Pages card sources", () => {
  it("[PGS-101] lists Home first, then the registered rows in registration order", async () => {
    registerSeoPageSource(async () => [row("/about", "About"), row("/privacy", "Privacy policy")]);
    registerSeoPageSource(() => [row("/terms", "Terms")]);
    const pages = await buildSeoPages(defaultSiteSettings());
    expect(pages.map((p) => [p.path, p.label])).toEqual([
      ["/", "Home"],
      ["/about", "About"],
      ["/privacy", "Privacy policy"],
      ["/terms", "Terms"],
    ]);
  });

  it("[PGS-101] passes the current settings to each source", async () => {
    const source = vi.fn(() => [] as SeoPageRow[]);
    registerSeoPageSource(source);
    const settings = { ...defaultSiteSettings(), title: "Alex Rivera" };
    await buildSeoPages(settings);
    expect(source).toHaveBeenCalledWith(settings);
  });

  it("[PGS-101] a failing source is logged and skipped; Home and the other sources still show", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("db down");
    registerSeoPageSource(() => Promise.reject(failure));
    registerSeoPageSource(() => [row("/terms", "Terms")]);
    const pages = await buildSeoPages(defaultSiteSettings());
    expect(pages.map((p) => p.path)).toEqual(["/", "/terms"]);
    expect(log).toHaveBeenCalledWith(expect.any(String), failure);
  });

  it("[PGS-101] a Next prerender abort in a source propagates and is not logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const abort = Object.assign(new Error('"use cache" called after prerender ended'), {
      digest: "HANGING_PROMISE_REJECTION",
    });
    registerSeoPageSource(() => Promise.reject(abort));
    await expect(buildSeoPages(defaultSiteSettings())).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
  });

  it("[PGS-101] without a registered source only the Home row is listed (unchanged output)", async () => {
    const settings = { ...defaultSiteSettings(), title: "Alex Rivera" };
    expect(await buildSeoPages(settings)).toEqual([
      {
        path: "/",
        label: "Home",
        metaTitle: "Alex Rivera",
        metaDescription: "",
        status: "no_description",
        indexed: true,
      },
    ]);
  });

  it("[PGS-101] the Home row counts the title length in code points, as the page rows do", async () => {
    const at = (title: string) => ({
      ...defaultSiteSettings(),
      title,
      description: "A description",
    });
    // 31 emoji are 62 UTF-16 units but 31 characters: not too long.
    expect((await buildSeoPages(at("😀".repeat(31))))[0]!.status).toBe("good");
    expect((await buildSeoPages(at("ক".repeat(60))))[0]!.status).toBe("good");
    expect((await buildSeoPages(at("ক".repeat(61))))[0]!.status).toBe("title_too_long");
  });

  it("[PGS-101] the Home row has no edit link or In Google switch fields; a source's rows keep theirs", async () => {
    registerSeoPageSource(() => [
      {
        ...row("/about", "About"),
        editHref: "/admin/pages/about",
        indexedSwitch: { href: "/api/admin/pages/about/indexed", version: 3 },
      },
    ]);
    const [home, about] = await buildSeoPages(defaultSiteSettings());
    expect(home).not.toHaveProperty("editHref");
    expect(home).not.toHaveProperty("indexedSwitch");
    expect(about).toMatchObject({
      editHref: "/admin/pages/about",
      indexedSwitch: { href: "/api/admin/pages/about/indexed", version: 3 },
    });
  });
});
