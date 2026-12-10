import { describe, expect, it } from "vitest";
import {
  emptyProjectEditable,
  maxProjectYear,
  PROJECT_LIMITS,
  projectCreateSchema,
  projectEditableSchema,
  projectMediaProcessInputSchema,
  projectOrderInputSchema,
  projectPublishableSchema,
  type ProjectEditable,
} from "../schemas/project";
import { slugFromName } from "../server/slug";

const cover = "uploads/2026/00000000-0000-4000-8000-000000000001-w1600.webp";

function valid(overrides: Partial<ProjectEditable> = {}): ProjectEditable {
  return {
    ...emptyProjectEditable(),
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Lead engineer",
    category: "Web apps",
    year: 2025,
    summary: "A booking app.",
    coverKey: cover,
    ...overrides,
  };
}

/** The field paths of every issue, or [] when the value passes. */
function paths(schema: typeof projectEditableSchema, value: unknown): string[] {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
}

describe("project validation", () => {
  it("[PRJ-006] the year is an integer from 1990 to next year", () => {
    const next = maxProjectYear();
    expect(paths(projectEditableSchema, valid({ year: 1990 }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ year: next }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ year: 1989 }))).toEqual(["year"]);
    expect(paths(projectEditableSchema, valid({ year: next + 1 }))).toEqual(["year"]);
    expect(paths(projectEditableSchema, valid({ year: 2024.5 }))).toEqual(["year"]);
  });

  it("[PRJ-006] live and source URLs are absolute http(s) URLs up to 200 characters or null", () => {
    expect(
      paths(projectEditableSchema, valid({ liveUrl: "https://skyvoya.com", repoUrl: null })),
    ).toEqual([]);
    expect(paths(projectEditableSchema, valid({ liveUrl: "http://skyvoya.com/a" }))).toEqual([]);
    const long = `https://a.com/${"x".repeat(PROJECT_LIMITS.url - 14)}`;
    expect(long).toHaveLength(200);
    expect(paths(projectEditableSchema, valid({ liveUrl: long }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ liveUrl: `${long}x` }))).toEqual(["liveUrl"]);
    expect(paths(projectEditableSchema, valid({ liveUrl: "skyvoya.com" }))).toEqual(["liveUrl"]);
    expect(paths(projectEditableSchema, valid({ repoUrl: "javascript:alert(1)" }))).toEqual([
      "repoUrl",
    ]);
    expect(paths(projectEditableSchema, valid({ repoUrl: "ftp://example.com/x" }))).toEqual([
      "repoUrl",
    ]);
    // An empty field is stored as null.
    const parsed = projectEditableSchema.parse({ ...valid(), liveUrl: "  " });
    expect(parsed.liveUrl).toBeNull();
  });

  it("[PRJ-006] text limits: category 30 trimmed, impact 60, captions 120, meta title 60, meta description 160", () => {
    expect(projectEditableSchema.parse(valid({ category: "  Web apps  " })).category).toBe(
      "Web apps",
    );
    expect(paths(projectEditableSchema, valid({ category: "x".repeat(30) }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ category: "x".repeat(31) }))).toEqual(["category"]);
    expect(paths(projectEditableSchema, valid({ impact: "x".repeat(61) }))).toEqual(["impact"]);
    expect(paths(projectEditableSchema, valid({ metaTitle: "x".repeat(61) }))).toEqual([
      "metaTitle",
    ]);
    expect(paths(projectEditableSchema, valid({ metaDescription: "x".repeat(161) }))).toEqual([
      "metaDescription",
    ]);
    const photo = {
      id: "p1",
      key: cover,
      variants: [],
      width: 10,
      height: 10,
      caption: "x".repeat(121),
    };
    expect(paths(projectEditableSchema, valid({ gallery: [photo] }))).toEqual([
      "gallery.0.caption",
    ]);
    expect(paths(projectEditableSchema, valid({ name: "x".repeat(61) }))).toEqual(["name"]);
    expect(paths(projectEditableSchema, valid({ role: "x".repeat(61) }))).toEqual(["role"]);
    expect(paths(projectEditableSchema, valid({ summary: "x".repeat(181) }))).toEqual(["summary"]);
  });

  it("[PRJ-006] the category is optional: empty or blank passes, also for publishing (OD-139)", () => {
    expect(paths(projectEditableSchema, valid({ category: "" }))).toEqual([]);
    expect(projectEditableSchema.parse(valid({ category: "   " })).category).toBe("");
    expect(paths(projectPublishableSchema, valid({ category: "" }))).toEqual([]);
  });

  it("[PRJ-006] at most 10 stack items of 1..40 characters, unique regardless of case", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `Tool ${i}`);
    expect(paths(projectEditableSchema, valid({ stack: ten }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ stack: [...ten, "Tool 10"] }))).toEqual(["stack"]);
    expect(paths(projectEditableSchema, valid({ stack: ["   "] }))).toEqual(["stack.0"]);
    expect(paths(projectEditableSchema, valid({ stack: ["x".repeat(41)] }))).toEqual(["stack.0"]);
    expect(paths(projectEditableSchema, valid({ stack: ["React", "react"] }))).toEqual(["stack.1"]);
    expect(projectEditableSchema.parse(valid({ stack: [" React "] })).stack).toEqual(["React"]);
  });

  it("[PRJ-006] at most 20 gallery photos, processed keys only", () => {
    const photo = (n: number) => ({
      id: `p${n}`,
      key: cover,
      variants: [],
      width: 10,
      height: 10,
      caption: "",
    });
    const twenty = Array.from({ length: 20 }, (_, i) => photo(i));
    expect(paths(projectEditableSchema, valid({ gallery: twenty }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ gallery: [...twenty, photo(20)] }))).toEqual([
      "gallery",
    ]);
    const original = { ...photo(1), key: "uploads/2026/00000000-0000-4000-8000-000000000001.png" };
    expect(paths(projectEditableSchema, valid({ gallery: [original] }))).toEqual(["gallery.0.key"]);
  });

  it("[PRJ-006] details pass the rich text schema with at most 20,000 characters", () => {
    const doc = (text: string) => ({
      type: "doc" as const,
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
    });
    expect(paths(projectEditableSchema, valid({ details: doc("x".repeat(20_000)) }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ details: doc("x".repeat(20_001)) }))).toEqual([
      "details",
    ]);
    const unsupported = {
      type: "doc",
      content: [{ type: "table" }],
    } as unknown as ProjectEditable["details"];
    expect(paths(projectEditableSchema, valid({ details: unsupported }))).toEqual(["details"]);
  });

  it("[PRJ-004] publishing requires name, role, year, summary and a cover image", () => {
    expect(paths(projectPublishableSchema, valid())).toEqual([]);
    expect(
      paths(projectPublishableSchema, { ...emptyProjectEditable(), slug: "x" }).sort(),
    ).toEqual(["coverKey", "name", "role", "summary", "year"]);
    // A draft may still be empty.
    expect(paths(projectEditableSchema, { ...emptyProjectEditable(), slug: "x" })).toEqual([]);
  });

  it("[PRJ-008] a slug is 1..80 lowercase ASCII words joined by single hyphens", () => {
    expect(paths(projectEditableSchema, valid({ slug: "sky-voya-2" }))).toEqual([]);
    for (const bad of [
      "",
      "Sky",
      "sky--voya",
      "-sky",
      "sky_voya",
      "x".repeat(81),
      "opengraph-image",
    ]) {
      expect([...new Set(paths(projectEditableSchema, valid({ slug: bad })))]).toEqual(["slug"]);
    }
    // On create the slug may be omitted (generated from the name).
    expect(projectCreateSchema.safeParse({ ...valid(), slug: undefined }).success).toBe(true);
  });

  it("[PRJ-008] slugs are generated from the name and suffixed -2, -3 on collision", () => {
    expect(slugFromName("Café Nova, Inc.", new Set())).toBe("cafe-nova-inc");
    expect(slugFromName("Skyvoya", new Set(["skyvoya"]))).toBe("skyvoya-2");
    expect(slugFromName("Skyvoya", new Set(["skyvoya", "skyvoya-2"]))).toBe("skyvoya-3");
    expect(slugFromName("!!!", new Set())).toBe("project");
    expect(slugFromName("Opengraph image", new Set())).toBe("project-opengraph-image");
    const long = slugFromName("a".repeat(100), new Set(["a".repeat(80)]));
    expect(long).toHaveLength(80);
    expect(long.endsWith("-2")).toBe(true);
  });

  it("[PRJ-009] the order input takes each project id once plus the order version", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(projectOrderInputSchema.safeParse({ ids: [id], version: 0 }).success).toBe(true);
    expect(projectOrderInputSchema.safeParse({ ids: [id, id], version: 1 }).success).toBe(false);
    expect(projectOrderInputSchema.safeParse({ ids: ["x"], version: 1 }).success).toBe(false);
  });

  it("[PRJ-010] media processing accepts raster upload keys only (JPEG, PNG, WebP)", () => {
    const key = (ext: string) => `uploads/2026/00000000-0000-4000-8000-000000000001.${ext}`;
    for (const ext of ["jpg", "png", "webp"]) {
      expect(
        projectMediaProcessInputSchema.safeParse({ kind: "cover", key: key(ext) }).success,
      ).toBe(true);
    }
    for (const ext of ["pdf", "svg", "avif"]) {
      expect(
        projectMediaProcessInputSchema.safeParse({ kind: "photo", key: key(ext) }).success,
      ).toBe(false);
    }
    expect(
      projectMediaProcessInputSchema.safeParse({ kind: "logo", key: key("png") }).success,
    ).toBe(false);
    expect(projectMediaProcessInputSchema.safeParse({ kind: "og", key: cover }).success).toBe(
      false,
    );
  });

  it("validates coverPattern against the 40 project pattern slugs or null", () => {
    expect(paths(projectEditableSchema, valid({ coverPattern: "sunset" }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ coverPattern: "sand-and-sky" }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ coverPattern: null }))).toEqual([]);
    expect(paths(projectEditableSchema, valid({ coverPattern: "not-a-pattern" }))).toEqual([
      "coverPattern",
    ]);
  });
});
