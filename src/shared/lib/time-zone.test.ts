import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, canonicalTimeZone } from "./time-zone";

describe("site time zone names", () => {
  it("[BLG-004] answers the canonical IANA spelling for a known zone, alias or other case", () => {
    expect(canonicalTimeZone("Europe/Berlin")).toBe("Europe/Berlin");
    expect(canonicalTimeZone("europe/berlin")).toBe("Europe/Berlin");
    expect(canonicalTimeZone(" utc ")).toBe("UTC");
    expect(canonicalTimeZone("US/Pacific")).toBe("America/Los_Angeles");
    expect(DEFAULT_TIME_ZONE).toBe("UTC");
  });

  it("[BLG-004] answers null for an unknown zone, bad characters, an empty or an over-long name", () => {
    for (const zone of [
      "Mars/Olympus",
      "Europe/Berlin;drop",
      "../../etc",
      "",
      "   ",
      "A".repeat(65),
    ]) {
      expect(canonicalTimeZone(zone), zone).toBeNull();
    }
  });
});
