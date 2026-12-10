import { describe, expect, it } from "vitest";
import { contributionsLine, formatStatValue, formatTotal } from "../lib/format";

describe("contribution line (view model)", () => {
  it("[GHB-061] the footer reads '<total> contributions in the last year', the total ungrouped as drawn", () => {
    expect(contributionsLine(1045)).toBe("1045 contributions in the last year");
    expect(formatTotal(1045)).toBe("1045");
    expect(contributionsLine(1_234_567)).toBe("1234567 contributions in the last year");
  });

  it("[GHB-061] one contribution is singular and zero is plural", () => {
    expect(contributionsLine(1)).toBe("1 contribution in the last year");
    expect(contributionsLine(0)).toBe("0 contributions in the last year");
  });
});

describe("hero stat value", () => {
  it("[GHB-080] the stat value is grouped en-US as drawn, including millions", () => {
    expect(formatStatValue(1045)).toBe("1,045");
    expect(formatStatValue(999)).toBe("999");
    expect(formatStatValue(1_234_567)).toBe("1,234,567");
  });
});
