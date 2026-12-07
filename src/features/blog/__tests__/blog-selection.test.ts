import { describe, expect, it } from "vitest";
import { homeSelection, morePosts } from "../lib/selection";

const post = (
  slug: string,
  publishedAt: string,
  extra: { pinned?: boolean; showOnHomepage?: boolean; tags?: string[] } = {},
) => ({
  slug,
  publishedAt,
  pinned: extra.pinned ?? false,
  showOnHomepage: extra.showOnHomepage ?? true,
  tags: extra.tags ?? [],
});

describe("blog selection", () => {
  it("[BLG-012] the home section shows the pinned post first, then the newest, at most 3", () => {
    const posts = [
      post("pinned-old", "2026-01-01T00:00:00Z", { pinned: true }),
      post("a", "2026-11-01T00:00:00Z"),
      post("b", "2026-10-01T00:00:00Z"),
      post("c", "2026-12-01T00:00:00Z"),
    ];
    expect(homeSelection(posts).map((p) => p.slug)).toEqual(["pinned-old", "c", "a"]);
  });

  it("[BLG-012] the pinned post leads only with Show on homepage; posts with it off are left out", () => {
    const posts = [
      post("pinned", "2026-12-01T00:00:00Z", { pinned: true, showOnHomepage: false }),
      post("hidden", "2026-11-20T00:00:00Z", { showOnHomepage: false }),
      post("a", "2026-11-01T00:00:00Z"),
      post("b", "2026-10-01T00:00:00Z"),
    ];
    expect(homeSelection(posts).map((p) => p.slug)).toEqual(["a", "b"]);
  });

  it("[BLG-070] More posts: those sharing the first tag (newest first), then the newest others, at most 2", () => {
    const current = post("current", "2026-11-01T00:00:00Z", { tags: ["Design Systems", "React"] });
    const posts = [
      current,
      post("newest-other", "2026-12-01T00:00:00Z", { tags: ["AI"] }),
      post("shares-old", "2026-01-01T00:00:00Z", { tags: ["React", "design systems"] }),
      post("only-second-tag", "2026-11-15T00:00:00Z", { tags: ["React"] }),
    ];
    expect(morePosts(current, posts).map((p) => p.slug)).toEqual(["shares-old", "newest-other"]);
    expect(morePosts(post("x", "2026-01-01T00:00:00Z"), posts).map((p) => p.slug)).toEqual([
      "newest-other",
      "only-second-tag",
    ]);
    expect(morePosts(current, [current])).toEqual([]);
  });
});
