import { describe, expect, it } from "vitest";
import {
  MAX_RECENT_PAGES,
  RECENT_PAGES_KEY,
  destinationForPath,
  parseRecentPages,
  readRecentPages,
  withVisit,
  writeRecentPages,
} from "../lib/recent-pages";

describe("recent admin pages", () => {
  it("[ADM-026] maps a path to its built admin destination (child routes to their page)", () => {
    expect(destinationForPath("/admin")?.label).toBe("Overview");
    expect(destinationForPath("/admin/experience")?.label).toBe("Experience");
    expect(destinationForPath("/admin/experience/123")?.label).toBe("Experience");
    expect(destinationForPath("/admin/seo")?.section).toBe("Site");
    expect(destinationForPath("/admin/site")).toBeUndefined();
    expect(destinationForPath("/admin/sign-in")).toBeUndefined();
    expect(destinationForPath("/admin/experiences")).toBeUndefined();
  });

  it("[ADM-026] keeps only known destinations, newest first, without repeats, up to the cap", () => {
    expect(parseRecentPages(null)).toEqual([]);
    expect(parseRecentPages("not json")).toEqual([]);
    expect(parseRecentPages('{"a":1}')).toEqual([]);
    expect(parseRecentPages('["/admin/seo","/evil","/admin/seo",3,"/admin"]')).toEqual([
      "/admin/seo",
      "/admin",
    ]);

    let list: string[] = [];
    list = withVisit(list, "/admin");
    list = withVisit(list, "/admin/seo");
    list = withVisit(list, "/admin");
    expect(list).toEqual(["/admin", "/admin/seo"]);
    expect(withVisit(list, "/somewhere")).toEqual(list);

    const all = [
      "/admin",
      "/admin/profile",
      "/admin/experience",
      "/admin/projects",
      "/admin/education",
      "/admin/stack",
      "/admin/blog",
      "/admin/messages",
      "/admin/sections",
      "/admin/seo",
    ];
    const capped = all.reduce<string[]>((acc, href) => withVisit(acc, href), []);
    expect(capped).toHaveLength(MAX_RECENT_PAGES);
    expect(capped[0]).toBe("/admin/seo");
  });

  it("[ADM-026] reads and writes the localStorage key and survives a blocked storage", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    writeRecentPages(storage, ["/admin/seo"]);
    expect(store.get(RECENT_PAGES_KEY)).toBe('["/admin/seo"]');
    expect(readRecentPages(storage)).toEqual(["/admin/seo"]);

    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readRecentPages(blocked)).toEqual([]);
    expect(() => writeRecentPages(blocked, ["/admin"])).not.toThrow();
    expect(readRecentPages(undefined)).toEqual([]);
  });
});
