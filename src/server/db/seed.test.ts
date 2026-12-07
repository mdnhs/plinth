import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_PROFILE } from "./seed-sample";
import * as seedModule from "./seed";

const root = join(__dirname, "..", "..", "..");
const importsSample = (text: string) =>
  /(from|import)\s*\(?\s*["'][^"']*seed-sample["']/.test(text);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("seed data", () => {
  it("[PRO-002] the default seed module carries no sample identity", () => {
    expect(Object.keys(seedModule)).not.toContain("PROFILE_DEFAULTS");
    const source = readFileSync(join(__dirname, "seed.ts"), "utf8");
    expect(source).not.toContain(SAMPLE_PROFILE.fullName);
    expect(importsSample(source)).toBe(false);
  });

  it("[PRO-002] runtime code never imports the sample seed (only tests, e2e and the seed script do)", () => {
    const offenders = walk(join(root, "src"))
      .filter((file) => /\.(ts|tsx|mts)$/.test(file))
      .filter((file) => !/\.test\.(ts|tsx)$/.test(file) && !file.endsWith("seed-sample.ts"))
      .filter((file) => {
        const text = readFileSync(file, "utf8");
        return importsSample(text) || text.includes(SAMPLE_PROFILE.fullName);
      })
      .map((file) => relative(root, file))
      // The dev-only design-system gallery and Figma-mirroring components keep their own Figma sample copy.
      .filter((file) => !file.includes("(dev)") && !file.startsWith("src/shared/ui/"));
    expect(offenders).toEqual([]);
  });

  it("[TEC-002] the sample tech stack is the home-drawn set: 3 groups, 18 technologies, monograms only", async () => {
    const { SAMPLE_TECH_STACK, SAMPLE_TECH_STACK_SECTION } = await import("./seed-sample");
    expect(
      SAMPLE_TECH_STACK.map((group) => [group.name, group.technologies.map((t) => t.name)]),
    ).toEqual([
      [
        "Frontend",
        ["Next.js", "React", "TypeScript", "Tailwind CSS", "shadcn/ui", "Redux", "Zustand"],
      ],
      ["Backend & data", ["Node.js", "PostgreSQL", "GraphQL", "REST APIs", "WebSockets"]],
      ["Tools & AI", ["Figma", "GitHub", "VS Code", "Claude", "OpenAI", "MCP"]],
    ]);
    const all = SAMPLE_TECH_STACK.flatMap((group) => group.technologies);
    expect(all).toHaveLength(18);
    // Monograms only: no technology carries a logo key.
    expect(all.every((tech) => Object.keys(tech).sort().join() === "monogram,name")).toBe(true);
    expect(all.filter((tech) => tech.monogram).map((tech) => tech.monogram)).toEqual([
      "Rx",
      "Z",
      "Nd",
      "Pg",
      "GQ",
      "{ }",
      "WS",
    ]);
    expect(SAMPLE_TECH_STACK_SECTION).toEqual({
      title: "Tech Stack",
      intro: "Tools and technologies I use to design, build and ship products.",
    });
    // The default seed creates no tech stack and no section title.
    expect(JSON.stringify(seedModule)).not.toContain("Tech Stack");
  });

  it("[BLG-002] the sample blog is the drawn list: six posts with their dates and reading times, the pin and the draft", async () => {
    const { SAMPLE_BLOG_POSTS, SAMPLE_BLOG_DRAFT, SAMPLE_BLOG_SECTION } =
      await import("./seed-sample");
    const { countWords, formatPostDate, readingMinutes } = await import("@/features/blog");
    const { postDraftSchema } = await import("@/features/blog");
    const { toPlainText } = await import("@/shared/lib/rich-text/plain-text");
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
    // The feature barrel import is slow on a loaded machine (it loads the storage and cache modules).
  }, 60_000);
});
