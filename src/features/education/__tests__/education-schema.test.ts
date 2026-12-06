import { describe, expect, it } from "vitest";
import {
  EDUCATION_LIMITS,
  educationInputSchema,
  educationLogoVariants,
  educationMediaProcessInputSchema,
  educationTypes,
  type EducationInput,
} from "../schemas/education";

const LOGO = "uploads/2026/00000000-0000-4000-8000-00000000a001-w256.webp";
const thisYear = new Date().getUTCFullYear();

function input(overrides: Partial<Record<keyof EducationInput, unknown>> = {}) {
  return {
    type: "degree",
    degree: "BSc in Computer Science and Engineering",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logoKey: null,
    visible: true,
    ...overrides,
  };
}

/** The field paths of the first failure, or null when the value is valid. */
function paths(value: unknown): string[] | null {
  const result = educationInputSchema.safeParse(value);
  return result.success ? null : result.error.issues.map((issue) => issue.path.join("."));
}

describe("education input validation", () => {
  it("[EDU-006] a complete entry is valid and its text is trimmed", () => {
    const parsed = educationInputSchema.parse(
      input({ degree: "  BSc  ", institution: " Westbrook ", location: " ", result: " A " }),
    );
    expect(parsed).toMatchObject({
      degree: "BSc",
      institution: "Westbrook",
      location: "",
      result: "A",
    });
  });

  it("[EDU-006] the type is one of degree, course and certificate", () => {
    expect([...educationTypes]).toEqual(["degree", "course", "certificate"]);
    for (const type of educationTypes) expect(paths(input({ type }))).toBeNull();
    expect(paths(input({ type: "diploma" }))).toEqual(["type"]);
  });

  it("[EDU-006] degree and institution are required, 1 to 120 characters", () => {
    expect(EDUCATION_LIMITS).toMatchObject({
      degree: 120,
      institution: 120,
      location: 80,
      result: 40,
    });
    expect(paths(input({ degree: "   " }))).toEqual(["degree"]);
    expect(paths(input({ institution: "" }))).toEqual(["institution"]);
    expect(paths(input({ degree: "a".repeat(120) }))).toBeNull();
    expect(paths(input({ degree: "a".repeat(121) }))).toEqual(["degree"]);
    expect(paths(input({ institution: "a".repeat(121) }))).toEqual(["institution"]);
  });

  it("[EDU-006] location is optional up to 80 characters and result up to 40", () => {
    expect(paths(input({ location: "", result: "" }))).toBeNull();
    expect(paths(input({ location: "a".repeat(80), result: "a".repeat(40) }))).toBeNull();
    expect(paths(input({ location: "a".repeat(81) }))).toEqual(["location"]);
    expect(paths(input({ result: "a".repeat(41) }))).toEqual(["result"]);
  });

  it("[EDU-006] lengths count code points, so a Bengali name and emoji are measured as typed", () => {
    const bengali = "বাংলাদেশ প্রকৌশল বিশ্ববিদ্যালয়";
    expect(educationInputSchema.parse(input({ institution: bengali })).institution).toBe(bengali);
    // 120 Bengali code points pass, 121 fail.
    const bn120 = "ক".repeat(120);
    expect(paths(input({ institution: bn120 }))).toBeNull();
    expect(paths(input({ institution: `${bn120}ক` }))).toEqual(["institution"]);
    // An emoji is one code point but two UTF-16 units: 40 of them fit the 40 limit of the result.
    expect("🎓".repeat(40).length).toBe(80);
    expect(paths(input({ result: "🎓".repeat(40) }))).toBeNull();
    expect(paths(input({ result: "🎓".repeat(41) }))).toEqual(["result"]);
    expect(paths(input({ degree: "علوم الحاسوب", location: "東京" }))).toBeNull();
  });

  it("[EDU-006] the start year is an integer from 1950 to next year", () => {
    expect(paths(input({ startYear: 1950, endYear: null }))).toBeNull();
    expect(paths(input({ startYear: 1949, endYear: null }))).toEqual(["startYear"]);
    expect(paths(input({ startYear: thisYear + 1, endYear: null }))).toBeNull();
    expect(paths(input({ startYear: thisYear + 2, endYear: null }))).toEqual(["startYear"]);
    expect(paths(input({ startYear: 2019.5 }))).toEqual(["startYear"]);
    expect(paths(input({ startYear: "2019" }))).toEqual(["startYear"]);
  });

  it("[EDU-006] the end year is null (ongoing) or an integer from the start year to ten years ahead", () => {
    expect(paths(input({ endYear: null }))).toBeNull();
    expect(paths(input({ startYear: 2023, endYear: 2023 }))).toBeNull();
    expect(paths(input({ startYear: 2023, endYear: 2022 }))).toEqual(["endYear"]);
    expect(paths(input({ endYear: thisYear + 10 }))).toBeNull();
    expect(paths(input({ endYear: thisYear + 11 }))).toEqual(["endYear"]);
    expect(paths(input({ endYear: 2023.5 }))).toEqual(["endYear"]);
  });

  it("[EDU-006] the logo is null or a processed logo key; originals and foreign keys are refused", () => {
    expect(paths(input({ logoKey: LOGO }))).toBeNull();
    expect(
      paths(input({ logoKey: "uploads/2026/00000000-0000-4000-8000-00000000a001.png" })),
    ).toEqual(["logoKey"]);
    expect(
      paths(input({ logoKey: "uploads/2026/00000000-0000-4000-8000-00000000a001-w1600.webp" })),
    ).toEqual(["logoKey"]);
    expect(paths(input({ logoKey: "../secrets/x-w256.webp" }))).toEqual(["logoKey"]);
  });

  it("[EDU-006] unknown fields and a missing visible flag are refused", () => {
    expect(paths({ ...input(), id: "x" })).toEqual([""]);
    const rest: Record<string, unknown> = input();
    delete rest.visible;
    expect(paths(rest)).toEqual(["visible"]);
  });

  it("[EDU-011] the stored variants of a logo are the shared -w128 and -w256 squares", () => {
    expect(educationLogoVariants(LOGO)).toEqual([
      { key: LOGO.replace("-w256", "-w128"), width: 128, height: 128 },
      { key: LOGO, width: 256, height: 256 },
    ]);
    expect(educationLogoVariants(null)).toEqual([]);
  });

  it("[EDU-010] media processing accepts raster upload keys of kind logo only", () => {
    const original = (ext: string) => `uploads/2026/00000000-0000-4000-8000-00000000a001.${ext}`;
    for (const ext of ["jpg", "png", "webp"]) {
      expect(
        educationMediaProcessInputSchema.safeParse({ kind: "logo", key: original(ext) }).success,
      ).toBe(true);
    }
    for (const value of [
      { kind: "logo", key: original("pdf") },
      { kind: "logo", key: original("avif") },
      { kind: "logo", key: "uploads/2026/x.svg" },
      { kind: "logo", key: LOGO },
      { kind: "photo", key: original("png") },
    ]) {
      expect(educationMediaProcessInputSchema.safeParse(value).success, JSON.stringify(value)).toBe(
        false,
      );
    }
  });
});
