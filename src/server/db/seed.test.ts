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
});
