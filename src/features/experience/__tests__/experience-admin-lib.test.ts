import { describe, expect, it } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import {
  countDirtyFields,
  filterAdminList,
  listCounts,
  readinessChecks,
  relativeTime,
  skillSuggestions,
  statusMeta,
} from "../lib/admin";
import { emptyExperienceEditable, type AdminExperienceListItem } from "../schemas/experience";

const now = new Date("2026-12-05T12:00:00Z");

function item(over: Partial<AdminExperienceListItem>): AdminExperienceListItem {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "kestrel-labs",
    status: "published",
    position: 0,
    role: "Software Engineer",
    company: "Kestrel Labs",
    location: "Lisbon, Portugal",
    startMonth: "2026-08",
    endMonth: null,
    isCurrent: true,
    logoKey: null,
    logoVariants: [],
    hasDraft: false,
    showDetailsLink: true,
    version: 1,
    publishedAt: now,
    draftUpdatedAt: null,
    updatedAt: now,
    ...over,
  };
}

describe("experience admin helpers", () => {
  it("[EXP-030] relative Updated reads like the list: 2 days ago, 3 weeks ago", () => {
    expect(relativeTime(new Date("2026-12-03T12:00:00Z"), now)).toBe("2 days ago");
    expect(relativeTime(new Date("2026-11-14T12:00:00Z"), now)).toBe("3 weeks ago");
    expect(relativeTime(new Date("2026-12-05T11:59:30Z"), now)).toBe("just now");
    expect(relativeTime(new Date("2026-12-05T09:00:00Z"), now)).toBe("3 hours ago");
    expect(relativeTime(new Date("2026-12-04T12:00:00Z"), now)).toBe("1 day ago");
    expect(relativeTime(new Date("2025-10-05T12:00:00Z"), now)).toBe("1 year ago");
  });

  it("[EXP-030] tabs count all, published and draft roles and filter by role or company", () => {
    const list = [
      item({ id: "a", role: "Software Engineer", company: "Kestrel Labs" }),
      item({ id: "b", role: "Designer", company: "Halcyon Software", status: "draft" }),
    ];
    expect(listCounts(list)).toEqual({ all: 2, published: 1, drafts: 1 });
    expect(filterAdminList(list, "drafts", "").map((i) => i.id)).toEqual(["b"]);
    expect(filterAdminList(list, "published", "").map((i) => i.id)).toEqual(["a"]);
    expect(filterAdminList(list, "all", "halcyon").map((i) => i.id)).toEqual(["b"]);
    expect(filterAdminList(list, "all", "  ENGINEER ").map((i) => i.id)).toEqual(["a"]);
  });

  it("[EXP-034] the header meta reads Live on the site or Draft · never published", () => {
    expect(statusMeta("published", new Date("2026-12-03T12:00:00Z"), now)).toBe(
      "Live on the site · last published 2 days ago",
    );
    expect(statusMeta("draft", null, now)).toBe("Draft · never published");
    expect(statusMeta("draft", new Date("2026-12-03T12:00:00Z"), now)).toBe(
      "Draft · last published 2 days ago",
    );
  });

  it("[EXP-042] the dirty count is the number of edited fields", () => {
    const base = emptyExperienceEditable();
    expect(countDirtyFields(base, base)).toBe(0);
    const edited = { ...base, role: "Engineer", skills: ["React"], isCurrent: true };
    expect(countDirtyFields(edited, base)).toBe(3);
  });

  it("[EXP-041] Ready to publish lists the six checks, met or not", () => {
    const empty = readinessChecks(emptyExperienceEditable());
    expect(empty.map((c) => [c.label, c.met])).toEqual([
      ["Role, company and start date", false],
      ["Summary fits in 2 lines (0/180)", false],
      ["Company logo uploaded", false],
      ["At least 3 skills", false],
      ["Details written", false],
      ["Gallery captions (0 of 0) — optional", true],
    ]);
    const full = readinessChecks({
      ...emptyExperienceEditable(),
      role: "Software Engineer",
      company: "Kestrel Labs",
      startMonth: "2026-08",
      summary: "x".repeat(138),
      logoKey: "uploads/2026/00000000-0000-4000-8000-000000000001-w256.webp",
      skills: ["a", "b", "c"],
      details: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Shipped it." }] }],
      },
      gallery: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
        id: `p${n}`,
        key: `uploads/2026/00000000-0000-4000-8000-00000000000${n}-w1600.webp`,
        variants: [],
        width: 10,
        height: 10,
        caption: n <= 5 ? "caption" : "",
      })),
    });
    expect(full.map((c) => [c.label, c.met])).toEqual([
      ["Role, company and start date", true],
      ["Summary fits in 2 lines (138/180)", true],
      ["Company logo uploaded", true],
      ["At least 3 skills", true],
      ["Details written", true],
      ["Gallery captions (5 of 7) — optional", false],
    ]);
    expect(full[5]!.optional).toBe(true);
    expect(
      readinessChecks({ ...emptyExperienceEditable(), details: EMPTY_RICH_TEXT })[4]!.met,
    ).toBe(false);
  });

  it("[EXP-036] suggestions are up to 3 skills of other roles not on this one", () => {
    expect(
      skillSuggestions(
        ["React", "React Native", "Redux", "Node.js", "TypeScript"],
        ["typescript"],
        "re",
      ),
    ).toEqual(["React", "React Native", "Redux"]);
    expect(skillSuggestions(["React", "Redux"], ["React"], "")).toEqual(["Redux"]);
  });
});
