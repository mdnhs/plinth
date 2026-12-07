import { describe, expect, it } from "vitest";
import {
  DISPLAY_DEFAULTS,
  SCROLL_SPEED_SECONDS,
  TECH_STACK_LIMITS,
  displaySettingsSchema,
  groupInputSchema,
  scrollSpeeds,
  techStackMediaProcessInputSchema,
  displaySettingsSaveInputSchema,
  groupSaveInputSchema,
  techStackOrderInputSchema,
  techStackVersionInputSchema,
  technologyInputSchema,
  technologySaveInputSchema,
  technologyLogoVariants,
} from "../schemas/tech-stack";

const GROUP = "00000000-0000-4000-8000-00000000b001";
const LOGO = "uploads/2026/00000000-0000-4000-8000-00000000a001-w256.webp";

function input(overrides: Record<string, unknown> = {}) {
  return {
    name: "Next.js",
    groupId: GROUP,
    monogram: "",
    logoKey: null,
    visible: true,
    ...overrides,
  };
}

/** The distinct field paths of the failures, or null when the value is valid. */
function paths(
  schema: {
    safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[] }[] } };
  },
  value: unknown,
): string[] | null {
  const result = schema.safeParse(value);
  return result.success
    ? null
    : [...new Set(result.error!.issues.map((issue) => issue.path.join(".")))];
}

describe("tech stack input validation", () => {
  it("[TEC-006] a complete technology is valid and its text is trimmed", () => {
    expect(
      technologyInputSchema.parse(input({ name: "  Next.js ", monogram: " N ", logoKey: LOGO })),
    ).toEqual({ name: "Next.js", groupId: GROUP, monogram: "N", logoKey: LOGO, visible: true });
  });

  it("[TEC-006] names are 1..40 code points in any script, after trimming", () => {
    expect(TECH_STACK_LIMITS).toEqual({ name: 40, groupName: 40, monogram: 3 });
    const bengali = "বাংলা".repeat(8); // 5 code points x 8 = 40
    expect([...bengali]).toHaveLength(40);
    expect(paths(technologyInputSchema, input({ name: bengali }))).toBeNull();
    expect(paths(technologyInputSchema, input({ name: `${bengali}ক` }))).toEqual(["name"]);
    expect(paths(technologyInputSchema, input({ name: "   " }))).toEqual(["name"]);
    expect(paths(groupInputSchema, { name: "ক".repeat(40) })).toBeNull();
    expect(paths(groupInputSchema, { name: "ক".repeat(41) })).toEqual(["name"]);
    expect(paths(groupInputSchema, { name: " " })).toEqual(["name"]);
  });

  it("[TEC-006] the monogram is 0..3 code points: a 3-grapheme monogram is valid, a 4-grapheme one refused", () => {
    expect(paths(technologyInputSchema, input({ monogram: "" }))).toBeNull();
    expect(paths(technologyInputSchema, input({ monogram: "{ }" }))).toBeNull();
    expect(paths(technologyInputSchema, input({ monogram: " WS " }))).toBeNull();
    expect(paths(technologyInputSchema, input({ monogram: "ABCD" }))).toEqual(["monogram"]);
  });

  it("[TEC-006] the logo is a processed -w256 upload key or null, the group a uuid, visible a boolean", () => {
    expect(paths(technologyInputSchema, input({ logoKey: LOGO.replace("-w256", "") }))).toEqual([
      "logoKey",
    ]);
    expect(
      paths(
        technologyInputSchema,
        input({ logoKey: "uploads/2026/00000000-0000-4000-8000-00000000a001.png" }),
      ),
    ).toEqual(["logoKey"]);
    expect(paths(technologyInputSchema, input({ logoKey: "https://evil.test/logo.svg" }))).toEqual([
      "logoKey",
    ]);
    expect(paths(technologyInputSchema, input({ groupId: "frontend" }))).toEqual(["groupId"]);
    expect(paths(technologyInputSchema, input({ visible: "yes" }))).toEqual(["visible"]);
    expect(paths(technologyInputSchema, input({ extra: 1 }))).toEqual([""]);
    expect(
      paths(technologyInputSchema, {
        name: "",
        groupId: "x",
        monogram: "TOOLONG",
        logoKey: 1,
        visible: 0,
      })?.sort(),
    ).toEqual(["groupId", "logoKey", "monogram", "name", "visible"]);
  });

  it("[TEC-006] settings take a scroll speed from the fixed list", () => {
    expect(scrollSpeeds).toEqual(["slow", "medium", "fast"]);
    expect(SCROLL_SPEED_SECONDS).toEqual({ slow: 40, medium: 25, fast: 15 });
    expect(displaySettingsSchema.parse(DISPLAY_DEFAULTS)).toEqual({
      autoScroll: false,
      showNames: true,
      grayscaleUntilHover: false,
      scrollSpeed: "slow",
    });
    expect(paths(displaySettingsSchema, { ...DISPLAY_DEFAULTS, scrollSpeed: "warp" })).toEqual([
      "scrollSpeed",
    ]);
    expect(paths(displaySettingsSchema, { ...DISPLAY_DEFAULTS, showNames: "on" })).toEqual([
      "showNames",
    ]);
  });

  it("[TEC-009] order bodies take uuids and leave a repeated id to the service, which answers 409", () => {
    const a = "00000000-0000-4000-8000-00000000c001";
    expect(paths(techStackOrderInputSchema, { ids: [a], version: 0 })).toBeNull();
    expect(paths(techStackOrderInputSchema, { ids: [a, "x"], version: 1 })).toEqual(["ids.1"]);
    // A duplicate is a mismatched id set (TEC-009: 409 order_mismatch), not a malformed body.
    expect(paths(techStackOrderInputSchema, { ids: [a, a], version: 1 })).toBeNull();
    expect(
      paths(techStackOrderInputSchema, { ids: Array.from({ length: 501 }, () => a), version: 1 }),
    ).toEqual(["ids"]);
  });

  it("[TEC-020] every version is capped at the int4 maximum, so an oversized one is a 400, not a database error", () => {
    const max = 2_147_483_647;
    const a = "00000000-0000-4000-8000-00000000c001";
    const bodies = [
      [technologySaveInputSchema, { technology: input(), version: max + 1 }],
      [groupSaveInputSchema, { group: { name: "Frontend" }, version: max + 1 }],
      [techStackVersionInputSchema, { version: max + 1 }],
      [displaySettingsSaveInputSchema, { settings: DISPLAY_DEFAULTS, version: max + 1 }],
      [techStackOrderInputSchema, { ids: [a], version: max + 1 }],
    ] as const;
    for (const [schema, body] of bodies) {
      expect(paths(schema, body)).toEqual(["version"]);
      expect(paths(schema, { ...body, version: max })).toBeNull();
    }
  });
});

describe("tech stack logo keys", () => {
  it("[TEC-013] the stored variants follow from the -w256 key; no new key shape is accepted", () => {
    expect(technologyLogoVariants(null)).toEqual([]);
    const base = LOGO.replace("-w256.webp", "");
    expect(technologyLogoVariants(LOGO)).toEqual([
      { key: `${base}-w128.webp`, width: 128, height: 128 },
      { key: LOGO, width: 256, height: 256 },
    ]);
    expect(paths(technologyInputSchema, input({ logoKey: `${base}-w512.webp` }))).toEqual([
      "logoKey",
    ]);
  });

  it("[TEC-012] processing takes raster original keys only, never SVG", () => {
    const original = "uploads/2026/00000000-0000-4000-8000-00000000a001";
    for (const ext of ["jpg", "png", "webp"]) {
      expect(
        paths(techStackMediaProcessInputSchema, { kind: "logo", key: `${original}.${ext}` }),
      ).toBeNull();
    }
    for (const ext of ["avif", "pdf", "svg"]) {
      expect(
        paths(techStackMediaProcessInputSchema, { kind: "logo", key: `${original}.${ext}` }),
      ).toEqual(["key"]);
    }
    expect(
      paths(techStackMediaProcessInputSchema, { kind: "photo", key: `${original}.png` }),
    ).toEqual(["kind"]);
  });
});
