import { describe, expect, it } from "vitest";
import { formatDuration, formatMonth, formatPeriod, inclusiveMonths } from "../lib/period";

const now = new Date("2026-12-05T10:00:00Z");

describe("experience period", () => {
  it("[EXP-062] formats the period line with Present for a current role", () => {
    expect(formatMonth("2024-03")).toBe("Mar 2024");
    expect(formatPeriod("2024-03", "2025-06", false)).toBe("Mar 2024 – Jun 2025");
    expect(formatPeriod("2026-09", null, true)).toBe("Sep 2026 – Present");
    // A current role ignores a stale end month.
    expect(formatPeriod("2026-09", "2026-10", true)).toBe("Sep 2026 – Present");
  });

  it("[EXP-062] counts inclusive months and formats yr/yrs/mo/mos (OD-108)", () => {
    expect(inclusiveMonths("2024-03", "2024-06")).toBe(4);
    expect(inclusiveMonths("2024-06", "2024-06")).toBe(1);
    expect(formatDuration("2026-09", null, true, now)).toBe("4 mos");
    expect(formatDuration("2024-06", "2024-06", false, now)).toBe("1 mo");
    expect(formatDuration("2023-01", "2024-02", false, now)).toBe("1 yr 2 mos");
    expect(formatDuration("2022-01", "2024-09", false, now)).toBe("2 yrs 9 mos");
    expect(formatDuration("2023-01", "2023-12", false, now)).toBe("1 yr");
    expect(formatDuration("2023-01", "2024-01", false, now)).toBe("1 yr 1 mo");
    // The current month comes from `now` (UTC), so the duration grows over time.
    expect(formatDuration("2026-09", null, true, new Date("2027-01-01T00:00:00Z"))).toBe("5 mos");
  });
});
