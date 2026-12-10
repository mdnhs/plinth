import { describe, expect, it } from "vitest";
import { LOGO_MAX_BYTES, LOGO_VARIANTS, TESTIMONIAL_AVATAR_VARIANTS } from "@/features/storage";

describe("logo media spec", () => {
  it("[EXP-011] logos produce contained -w128 and -w256 squares", () => {
    expect(LOGO_VARIANTS).toEqual([
      { suffix: "-w128", width: 128, height: 128, fit: "contain" },
      { suffix: "-w256", width: 256, height: 256, fit: "contain" },
    ]);
  });

  it("[EXP-010] a logo is at most 5 MB", () => {
    expect(LOGO_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});

describe("testimonial photo media spec", () => {
  it("[TST-011] photos produce cover-cropped -w128 and -w256 squares (the logo suffixes)", () => {
    expect(TESTIMONIAL_AVATAR_VARIANTS).toEqual([
      { suffix: "-w128", width: 128, height: 128, fit: "cover" },
      { suffix: "-w256", width: 256, height: 256, fit: "cover" },
    ]);
  });
});
