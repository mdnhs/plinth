import { describe, expect, it } from "vitest";
import {
  countDirtyFields,
  degreeLabel,
  emptyEducationForm,
  endYearOptions,
  entryLabel,
  formFromEntry,
  startYearOptions,
  validateEducationForm,
  type EducationForm,
} from "../lib/admin";
import type { AdminEducation } from "../schemas/education";

const now = new Date("2026-12-07T12:00:00Z");

function entry(over: Partial<AdminEducation> = {}): AdminEducation {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    type: "degree",
    degree: "BSc in Computer Science and Engineering",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logoKey: null,
    logo: null,
    visible: true,
    position: 0,
    version: 3,
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...over,
  };
}

describe("education admin form state", () => {
  it("[EDU-034] a new entry starts as a degree shown on the site, with no start year and Present", () => {
    expect(emptyEducationForm()).toEqual({
      type: "degree",
      degree: "",
      institution: "",
      location: "",
      startYear: null,
      endYear: null,
      result: "",
      logoKey: null,
      visible: true,
    });
  });

  it("[EDU-034] an entry's form holds only the editable fields", () => {
    expect(formFromEntry(entry())).toEqual({
      type: "degree",
      degree: "BSc in Computer Science and Engineering",
      institution: "Westbrook Institute of Technology",
      location: "Lisbon, Portugal",
      startYear: 2019,
      endYear: 2023,
      result: "CGPA 3.50 / 4.00",
      logoKey: null,
      visible: true,
    });
  });

  it("[EDU-038] the dirty count is the number of edited fields", () => {
    const base = formFromEntry(entry());
    expect(countDirtyFields(base, base)).toBe(0);
    const edited: EducationForm = {
      ...base,
      degree: "MSc",
      endYear: null,
      visible: false,
    };
    expect(countDirtyFields(edited, base)).toBe(3);
    // Typing a value back to the saved one is not an edit.
    expect(countDirtyFields({ ...base, degree: `${base.degree}` }, base)).toBe(0);
  });

  it("[EDU-034] the Degree field label follows the type (OD-162)", () => {
    expect(degreeLabel("degree")).toBe("Degree");
    expect(degreeLabel("course")).toBe("Course");
    expect(degreeLabel("certificate")).toBe("Certificate");
  });

  it("[EDU-034] Start year runs from next year down to 1950 after a placeholder", () => {
    const options = startYearOptions(now);
    expect(options[0]).toEqual({ value: "", label: "Choose a year" });
    expect(options[1]).toEqual({ value: "2027", label: "2027" });
    expect(options.at(-1)).toEqual({ value: "1950", label: "1950" });
    expect(options).toHaveLength(1 + (2027 - 1950 + 1));
  });

  it("[EDU-034] End year is Present, then ten years ahead down to the start year", () => {
    const options = endYearOptions(2019, null, now);
    expect(options[0]).toEqual({ value: "", label: "Present" });
    expect(options[1]).toEqual({ value: "2036", label: "2036" });
    expect(options.at(-1)).toEqual({ value: "2019", label: "2019" });
    // Without a start year the list runs down to 1950.
    expect(endYearOptions(null, null, now).at(-1)).toEqual({ value: "1950", label: "1950" });
    // A stored end year before a newly chosen start stays listed, so the select shows it (and the error).
    expect(endYearOptions(2024, 2023, now).at(-1)).toEqual({ value: "2023", label: "2023" });
  });

  it("[EDU-030] a row is named by its degree, or 'Untitled entry'", () => {
    expect(entryLabel({ degree: "MSc" })).toBe("MSc");
    expect(entryLabel({ degree: "  " })).toBe("Untitled entry");
  });
});

describe("education admin client validation (EDU-036)", () => {
  const valid = formFromEntry(entry());

  it("[EDU-036] a valid form gives the trimmed input the API takes", () => {
    const result = validateEducationForm({ ...valid, degree: "  MSc  " });
    expect(result.ok && result.input.degree).toBe("MSc");
  });

  it("[EDU-036] a missing start year is an error on startYear", () => {
    const result = validateEducationForm({ ...valid, startYear: null });
    expect(result.ok ? null : result.errors).toEqual({ startYear: "Choose a year" });
  });

  it("[EDU-036] an end year before the start year is an error on endYear", () => {
    const result = validateEducationForm({ ...valid, startYear: 2024, endYear: 2023 });
    expect(result.ok ? null : result.errors).toEqual({
      endYear: "The end year can't be before the start year",
    });
  });

  it("[EDU-036] empty degree and institution are errors on their own fields", () => {
    const result = validateEducationForm({ ...valid, degree: " ", institution: "" });
    expect(result.ok ? null : Object.keys(result.errors)).toEqual(["degree", "institution"]);
  });

  it("[EDU-036] Bengali text is measured in code points: 120 letters pass, 121 fail", () => {
    // "শি" is two code points; 60 of them make 120.
    const bengali = "শি".repeat(60);
    expect(validateEducationForm({ ...valid, institution: bengali }).ok).toBe(true);
    const result = validateEducationForm({ ...valid, institution: `${bengali}ক` });
    expect(result.ok ? null : Object.keys(result.errors)).toEqual(["institution"]);
  });
});
