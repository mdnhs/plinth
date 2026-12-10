import { describe, expect, it } from "vitest";
import * as seedModule from "@/server/db/seed";
import { SAMPLE_BLOG_DRAFT, SAMPLE_BLOG_POSTS, SAMPLE_BLOG_SECTION } from "@/server/db/seed-sample";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { countWords, formatPostDate, readingMinutes } from "../lib/format";
import { postDraftSchema } from "../schemas/post";

// Pure modules only (no feature barrel): the unit test never loads pg, sharp or next/cache.
describe("blog sample seed", () => {
  it("[BLG-002] the sample blog is the drawn list: six posts with their dates and reading times, the pin and the draft", () => {
    const minutes = (body: unknown) => readingMinutes(countWords(toPlainText(body, 100_000)));
    expect(
      SAMPLE_BLOG_POSTS.map((p) => [
        p.title,
        formatPostDate(p.publishedAt, "UTC"),
        minutes(p.body),
      ]),
    ).toEqual([
      ["Building a design system with shadcn/ui and Tailwind", "Nov 12, 2026", 6],
      ["Automating frontend work with Claude Code and MCP", "Oct 28, 2026", 8],
      ["Cutting initial page load by 30% in a Next.js app", "Sep 15, 2026", 5],
      ["Role-based access control in a B2B booking platform", "Aug 20, 2026", 7],
      ["Migrating a legacy codebase to TypeScript, one module at a time", "Jul 09, 2026", 4],
      ["Building an image editor plugin with Konva", "Jun 18, 2026", 6],
    ]);
    expect(SAMPLE_BLOG_POSTS.map((p) => p.minutes)).toEqual(
      SAMPLE_BLOG_POSTS.map((p) => minutes(p.body)),
    );
    expect(SAMPLE_BLOG_POSTS.map((p) => p.pinned)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    // The four drawn chips, most used first then by name (OD-188).
    const counts = new Map<string, number>();
    for (const p of SAMPLE_BLOG_POSTS)
      for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    expect(
      [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag),
    ).toEqual(["Design Systems", "AI & Agents", "Performance", "Next.js"]);
    // The first post carries the drawn article (63:853) and every body is a valid post body.
    expect(JSON.stringify(SAMPLE_BLOG_POSTS[0]!.body)).toContain("Why tokens first");
    for (const p of [...SAMPLE_BLOG_POSTS, SAMPLE_BLOG_DRAFT]) {
      const snapshot: Partial<typeof p & { publishedAt: string }> = { ...p };
      delete snapshot.minutes;
      delete snapshot.publishedAt;
      expect(postDraftSchema.safeParse(snapshot).success, p.slug).toBe(true);
    }
    expect(SAMPLE_BLOG_POSTS.every((p) => p.coverKey && p.coverVariants.length === 3)).toBe(true);
    expect([
      SAMPLE_BLOG_DRAFT.title,
      SAMPLE_BLOG_DRAFT.excerpt,
      SAMPLE_BLOG_DRAFT.tags,
      SAMPLE_BLOG_DRAFT.slug,
      minutes(SAMPLE_BLOG_DRAFT.body),
    ]).toEqual([
      "Zustand vs Redux for a booking flow",
      "",
      ["State management", "React"],
      "zustand-vs-redux-booking-flow",
      2,
    ]);
    expect(SAMPLE_BLOG_SECTION).toEqual({
      intro: "Notes on frontend architecture, tooling and performance.",
      listIntro: "Notes on frontend architecture, design systems, and AI-assisted development.",
    });
    // The default seed creates no posts and no blog copy.
    expect(JSON.stringify(seedModule)).not.toContain("Notes on frontend");
  });
});
