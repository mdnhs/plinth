import { describe, expect, it } from "vitest";
import { adminYears, institutionLine, programLine, yearsBadge } from "../lib/format";

const now = new Date("2026-12-07T12:00:00Z");
const entry = (overrides: Partial<Parameters<typeof programLine>[0]> = {}) => ({
  type: "degree" as const,
  startYear: 2019,
  endYear: 2023 as number | null,
  result: "",
  ...overrides,
});

describe("education display formatting", () => {
  it("[EDU-009] the years badge joins the years with a spaced en dash as drawn, not an ASCII hyphen", () => {
    expect(yearsBadge({ startYear: 2019, endYear: 2023 })).toBe("2019 – 2023");
  });

  it("[EDU-009] the years badge of an ongoing entry ends with Present", () => {
    expect(yearsBadge({ startYear: 2024, endYear: null })).toBe("2024 – Present");
  });

  it("[EDU-009] the years badge shows one year when start and end are equal", () => {
    expect(yearsBadge({ startYear: 2023, endYear: 2023 })).toBe("2023");
  });

  it("[EDU-009] the admin list years use a spaced en dash", () => {
    expect(adminYears({ startYear: 2019, endYear: 2023 })).toBe("2019 – 2023");
    expect(adminYears({ startYear: 2024, endYear: null })).toBe("2024 – Present");
    expect(adminYears({ startYear: 2023, endYear: 2023 })).toBe("2023");
  });

  it("[EDU-009] a finished degree reads <N>-year program · Graduated <end>", () => {
    expect(programLine(entry(), now)).toBe("4-year program · Graduated 2023");
    expect(programLine(entry({ startYear: 2022, endYear: 2023 }), now)).toBe(
      "1-year program · Graduated 2023",
    );
  });

  it("[EDU-009] a degree ending after the current year reads Expected <end>", () => {
    expect(programLine(entry({ startYear: 2024, endYear: 2028 }), now)).toBe(
      "4-year program · Expected 2028",
    );
    // The current year itself is not in the future.
    expect(programLine(entry({ startYear: 2022, endYear: 2026 }), now)).toBe(
      "4-year program · Graduated 2026",
    );
  });

  it("[EDU-009] an ongoing degree reads In progress", () => {
    expect(programLine(entry({ startYear: 2024, endYear: null }), now)).toBe("In progress");
  });

  it("[EDU-009] the program length is left out when it is under one year", () => {
    expect(programLine(entry({ startYear: 2023, endYear: 2023 }), now)).toBe("Graduated 2023");
  });

  it("[EDU-009] a course reads Course · Completed <end>", () => {
    expect(programLine(entry({ type: "course", startYear: 2022, endYear: 2022 }), now)).toBe(
      "Course · Completed 2022",
    );
    expect(programLine(entry({ type: "course", startYear: 2026, endYear: null }), now)).toBe(
      "Course · In progress",
    );
    expect(programLine(entry({ type: "course", startYear: 2026, endYear: 2027 }), now)).toBe(
      "Course · Expected 2027",
    );
  });

  it("[EDU-009] a certificate reads Certificate · Issued <end>", () => {
    expect(programLine(entry({ type: "certificate", startYear: 2021, endYear: 2021 }), now)).toBe(
      "Certificate · Issued 2021",
    );
    expect(programLine(entry({ type: "certificate", startYear: 2026, endYear: null }), now)).toBe(
      "Certificate · In progress",
    );
  });

  it("[EDU-009] a non-empty result is appended to the program line", () => {
    expect(programLine(entry({ result: "CGPA 3.50 / 4.00" }), now)).toBe(
      "4-year program · Graduated 2023 · CGPA 3.50 / 4.00",
    );
    expect(programLine(entry({ type: "course", endYear: 2019, result: "Distinction" }), now)).toBe(
      "Course · Completed 2019 · Distinction",
    );
    expect(programLine(entry({ result: "   " }), now)).toBe("4-year program · Graduated 2023");
  });

  it("[EDU-009] the institution line leaves out an empty location", () => {
    expect(
      institutionLine({
        institution: "Westbrook Institute of Technology",
        location: "Lisbon, Portugal",
      }),
    ).toBe("Westbrook Institute of Technology · Lisbon, Portugal");
    expect(institutionLine({ institution: "Westbrook", location: "" })).toBe("Westbrook");
    expect(institutionLine({ institution: "Westbrook", location: "  " })).toBe("Westbrook");
  });
});
