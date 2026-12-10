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

  it("[PGS-003] the sample pages are the drawn About, Privacy Policy and Terms, canonical rich text, Privacy out of Google", async () => {
    const { SAMPLE_PAGES, SAMPLE_PAGES_UPDATED_AT } = await import("./seed-sample");
    const { normalizeRichText } = await import("../../shared/lib/rich-text/normalize");
    const { toPlainText } = await import("../../shared/lib/rich-text/plain-text");
    expect(SAMPLE_PAGES.map((page) => [page.key, page.title, page.intro, page.indexed])).toEqual([
      [
        "about",
        "About",
        "Software engineer in Lisbon building fast, accessible products for travel and commerce.",
        true,
      ],
      ["privacy", "Privacy Policy", "How this site handles your information.", false],
      ["terms", "Terms", "The rules for using this site and its content.", true],
    ]);
    // Stored documents are exactly what the shared pipeline produces (RTE-002).
    for (const page of SAMPLE_PAGES)
      expect(normalizeRichText(page.body), page.key).toEqual(page.body);
    const headings = (key: string) =>
      SAMPLE_PAGES.find((page) => page.key === key)!
        .body.content.filter((block) => block.type === "heading")
        .map((block) => toPlainText({ type: "doc", content: [block] }, 200));
    expect(headings("about")).toEqual(["Hi, I’m Alex"]);
    expect(headings("privacy")).toEqual([
      "What this page covers",
      "Information I collect",
      "How it’s used",
      "Your choices",
    ]);
    expect(headings("terms")).toEqual([
      "About these terms",
      "Using this site",
      "Work & projects",
      "Changes",
    ]);
    // "Last updated · Nov 24, 2026" as drawn.
    expect(new Date(SAMPLE_PAGES_UPDATED_AT).toISOString().slice(0, 10)).toBe("2026-11-24");
    // The default seed creates no page and no footer.
    const source = readFileSync(join(__dirname, "seed.ts"), "utf8");
    expect(source).not.toMatch(/sitePages|siteFooter|site_pages|site_footer/);
  });

  it("[TST-002] the sample testimonials are three fictional people with the drawn quotes and roles, no photos", async () => {
    const { SAMPLE_TESTIMONIALS, SAMPLE_TESTIMONIALS_SECTION } = await import("./seed-sample");
    const { initialsFor, roleLine } = await import("@/features/testimonials");
    expect(
      SAMPLE_TESTIMONIALS.map((t) => [
        t.authorName,
        roleLine({ authorRole: t.authorRole ?? "", company: t.company ?? "" }),
        initialsFor({ authorName: t.authorName, initials: t.initials ?? "" }),
      ]),
    ).toEqual([
      ["Hana Sato", "Engineering Lead · Halcyon", "HS"],
      ["Priya Desai", "Product Designer · Kestrel Labs", "PD"],
      ["Pablo Ortiz", "Product Owner · Basketly", "PO"],
    ]);
    expect(SAMPLE_TESTIMONIALS.map((t) => t.quote)).toEqual([
      "Alex turned a messy booking flow into something our whole team could reason about. Reviews got faster and bugs got rarer.",
      "He cares about the details users never notice until they’re missing — keyboard support, loading states, empty states.",
      "Reliable, clear in code review, and quick to pick up new tools. Our design system adoption doubled after his rework.",
    ]);
    // Derived initials (no override), every one shown, no photo.
    expect(
      SAMPLE_TESTIMONIALS.every(
        (t) => t.initials === "" && t.visible === true && t.avatarKey === null,
      ),
    ).toBe(true);
    expect(SAMPLE_TESTIMONIALS_SECTION).toEqual({
      title: "Testimonials",
      intro: "What teammates and clients say about working with me.",
    });
    // The default seed creates no testimonial and no section intro.
    expect(JSON.stringify(seedModule)).not.toContain("What teammates");
    expect(JSON.stringify(seedModule)).not.toContain("Halcyon");
  });

  it("[MSG-002] the sample contact content is the drawn copy and the default seed creates none", async () => {
    const { SAMPLE_CONTACT_EMAIL, SAMPLE_CONTACT_SETTINGS, SAMPLE_CONTACT_SECTION } =
      await import("./seed-sample");
    const { richTextDocSchema } = await import("../../shared/lib/rich-text/schema");
    expect(SAMPLE_CONTACT_EMAIL).toBe("hello@alexrivera.dev");
    expect(SAMPLE_CONTACT_SETTINGS).toMatchObject({
      replyTimeLabel: "Usually replies within 24 hours",
      bookCallLabel: "Book a 15-min call",
      topics: ["Job", "Freelance", "Collaboration", "Speaking", "Just saying hi"],
      quickReplies: ["Thanks, will reply soon", "Let’s schedule a call"],
      pageTitle: "Let’s talk",
      pageIntro: "Tell me about your project, role or idea. I usually reply within 24 hours.",
    });
    // A reserved test domain, https only (MSG-008).
    expect(new URL(SAMPLE_CONTACT_SETTINGS.bookCallUrl).protocol).toBe("https:");
    expect(new URL(SAMPLE_CONTACT_SETTINGS.bookCallUrl).hostname).toMatch(/\.test$/);
    // The "Good to know" body is a canonical rich-text document: an h2 and the three drawn bullets.
    expect(richTextDocSchema.safeParse(SAMPLE_CONTACT_SETTINGS.pageBody).success).toBe(true);
    expect(JSON.stringify(SAMPLE_CONTACT_SETTINGS.pageBody)).toContain("Good to know");
    expect(SAMPLE_CONTACT_SETTINGS.pageBody.content[1]).toMatchObject({ type: "bulletList" });
    expect(SAMPLE_CONTACT_SECTION).toEqual({
      title: "Let's Talk",
      intro: "Have a role or project in mind? I usually reply within 24 hours.",
    });
    // The default seed creates no contact content (only the `contact` layout entry, MSG-041).
    const source = readFileSync(join(__dirname, "seed.ts"), "utf8");
    for (const text of [SAMPLE_CONTACT_EMAIL, "Usually replies", "Have a role or project"]) {
      expect(source).not.toContain(text);
    }
    expect(source).not.toMatch(/contactSettings|contact_settings/u);
  });

  it("[GHB-090] the sample GitHub data is alexrivera, the drawn section copy and the Figma calendar; the default seed sets none", async () => {
    const { SAMPLE_GITHUB_USERNAME, SAMPLE_GITHUB_SECTION, sampleGithubCalendar } =
      await import("./seed-sample");
    const { githubCalendarSchema, normaliseCalendar } = await import("@/features/github");
    const { FIGMA_LOGIN, FIGMA_TOTAL, figmaResponse } = await import("@/features/github/testing");
    expect(SAMPLE_GITHUB_USERNAME).toBe("alexrivera");
    expect(SAMPLE_GITHUB_USERNAME).toBe(FIGMA_LOGIN);
    expect(SAMPLE_GITHUB_SECTION).toEqual({
      title: "GitHub Contributions",
      intro: "Day-to-day commits across work and side projects.",
    });
    // The stored snapshot is exactly what a GitHub answer with the drawn calendar normalises to (no network).
    const calendar = sampleGithubCalendar();
    expect(githubCalendarSchema.safeParse(calendar).success).toBe(true);
    expect(calendar).toEqual(normaliseCalendar(figmaResponse(), FIGMA_LOGIN));
    expect(calendar.total).toBe(FIGMA_TOTAL);
    // Each call gives a fresh copy (the seed may not share one mutable object between rows).
    expect(sampleGithubCalendar()).not.toBe(calendar);
    // The default seed writes no username, so a fresh install shows no GitHub section.
    const source = readFileSync(join(__dirname, "seed.ts"), "utf8");
    expect(source).not.toMatch(/githubUsername|github_username|githubSnapshot|alexrivera/u);
  });
});
