import { describe, expect, it } from "vitest";
import { jsonLd } from "@/features/seo";
import { educationJsonLd } from "../lib/json-ld";

const degree = {
  type: "degree" as const,
  degree: "BSc in Computer Science and Engineering",
  institution: "Westbrook Institute of Technology",
  location: "Lisbon, Portugal",
  endYear: 2023 as number | null,
};

describe("educationJsonLd", () => {
  it("[EDU-075] is an ItemList of EducationalOccupationalCredential items in order", () => {
    const course = { ...degree, type: "course" as const, degree: "Advanced React", endYear: 2024 };
    expect(educationJsonLd([degree, course])).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          item: {
            "@type": "EducationalOccupationalCredential",
            name: "BSc in Computer Science and Engineering",
            credentialCategory: "degree",
            recognizedBy: {
              "@type": "EducationalOrganization",
              name: "Westbrook Institute of Technology",
              address: "Lisbon, Portugal",
            },
            dateCreated: "2023",
          },
        },
        {
          "@type": "ListItem",
          position: 2,
          item: {
            "@type": "EducationalOccupationalCredential",
            name: "Advanced React",
            credentialCategory: "course",
            recognizedBy: {
              "@type": "EducationalOrganization",
              name: "Westbrook Institute of Technology",
              address: "Lisbon, Portugal",
            },
            dateCreated: "2024",
          },
        },
      ],
    });
  });

  it("[EDU-075] leaves out an empty location and the date of an ongoing entry", () => {
    const item = (
      educationJsonLd([{ ...degree, location: " ", endYear: null }])!.itemListElement as {
        item: Record<string, unknown>;
      }[]
    )[0]!.item;
    expect(item.recognizedBy).toEqual({
      "@type": "EducationalOrganization",
      name: degree.institution,
    });
    expect(item).not.toHaveProperty("dateCreated");
  });

  it("[EDU-075] leaves out dateCreated for an end year after the current year", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    const [expected, thisYear] = (
      educationJsonLd(
        [
          { ...degree, endYear: 2027 },
          { ...degree, endYear: 2026 },
        ],
        now,
      )!.itemListElement as { item: Record<string, unknown> }[]
    ).map((e) => e.item);
    expect(expected).not.toHaveProperty("dateCreated");
    expect(thisYear!.dateCreated).toBe("2026");
  });

  it("[EDU-075] is null when no entry is visible", () => {
    expect(educationJsonLd([])).toBeNull();
  });

  it("[EDU-075] a </script> institution name cannot leave the tag and a Bengali name stays intact", () => {
    const data = educationJsonLd([
      { ...degree, institution: "</script><script>alert(1)</script>" },
      { ...degree, institution: "ঢাকা বিশ্ববিদ্যালয়" },
    ])!;
    const text = jsonLd(data);
    expect(text).not.toContain("</script");
    expect(text).toContain("ঢাকা বিশ্ববিদ্যালয়");
    expect(JSON.parse(text)).toEqual(data);
  });
});
