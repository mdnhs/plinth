import { describe, expect, it } from "vitest";
import { galleryTiles, parsePhotoParam } from "@/shared/ui/gallery";
import {
  experienceStats,
  nextRoleOf,
  periodLine,
  railKinds,
  splitTags,
  toTimelineRoles,
  type PublicRoleLike,
} from "../lib/public-view";

const role = (over: Partial<PublicRoleLike>): PublicRoleLike => ({
  slug: "a",
  role: "Engineer",
  company: "Acme",
  location: "Lisbon, Portugal",
  startMonth: "2026-08",
  endMonth: null,
  isCurrent: true,
  showOnHomepage: true,
  showDetailsLink: true,
  ...over,
});

const now = new Date("2026-11-15T00:00:00Z");

describe("public experience view", () => {
  it("[EXP-062] the period line reads 'Mon YYYY – Present (N mos)  ·  Location' with an inclusive month count", () => {
    expect(periodLine(role({}), now)).toBe("Aug 2026 – Present (4 mos)  ·  Lisbon, Portugal");
    expect(
      periodLine(role({ startMonth: "2025-07", endMonth: "2026-08", isCurrent: false }), now),
    ).toBe("Jul 2025 – Aug 2026 (1 yr 2 mos)  ·  Lisbon, Portugal");
    expect(periodLine(role({ location: "" }), now)).toBe("Aug 2026 – Present (4 mos)");
  });

  it("[EXP-061] a role right below a role at the same company gets the hollow dot, others the logo (OD-96)", () => {
    expect(
      railKinds([
        role({ company: "Kestrel" }),
        role({ company: "Halcyon" }),
        role({ company: "halcyon " }),
      ]),
    ).toEqual(["logo", "logo", "dot"]);
  });

  it("[EXP-061] skill tags show the first four and '+N' for the rest (OD-112)", () => {
    expect(splitTags(["a", "b", "c", "d", "e", "f"])).toEqual({
      shown: ["a", "b", "c", "d"],
      hidden: ["e", "f"],
    });
    expect(splitTags(["a"])).toEqual({ shown: ["a"], hidden: [] });
  });

  it("[EXP-063] stats count the shown roles, their distinct companies and the earliest start year", () => {
    expect(
      experienceStats([
        role({ company: "Kestrel", startMonth: "2026-08" }),
        role({ company: "Halcyon", startMonth: "2025-07" }),
        role({ company: "HALCYON", startMonth: "2022-10" }),
      ]),
    ).toEqual({ roles: 3, companies: 2, since: "2022" });
  });

  it("[EXP-069] the timeline lists only roles shown on the homepage; a hidden details page drops its link", () => {
    const list = toTimelineRoles(
      [
        role({ slug: "a" }),
        role({ slug: "b", showOnHomepage: false }),
        role({ slug: "c", showDetailsLink: false }),
      ],
      now,
    );
    expect(list.map((r) => r.slug)).toEqual(["a", "c"]);
    expect(list.map((r) => r.detailsHref)).toEqual(["/experience/a", undefined]);
  });

  it("[EXP-064] the next role is the following public role with a details page; none after the last", () => {
    const roles = [
      role({ slug: "a" }),
      role({ slug: "b", showDetailsLink: false }),
      role({ slug: "c", showOnHomepage: false }),
    ];
    expect(nextRoleOf(roles, "a")?.slug).toBe("c");
    expect(nextRoleOf(roles, "c")).toBeNull();
  });

  it("[EXP-065] gallery tiles: 1 full, 2 large, 3-6 two large plus small, more than 6 ends in '+N VIEW ALL' (OD-105)", () => {
    expect(galleryTiles(1)).toEqual({ large: [0], small: [], more: null });
    expect(galleryTiles(2)).toEqual({ large: [0, 1], small: [], more: null });
    expect(galleryTiles(5)).toEqual({ large: [0, 1], small: [2, 3, 4], more: null });
    expect(galleryTiles(6)).toEqual({ large: [0, 1], small: [2, 3, 4, 5], more: null });
    expect(galleryTiles(14)).toEqual({
      large: [0, 1],
      small: [2, 3, 4, 5],
      more: { count: 8, open: 6 },
    });
  });

  it("[EXP-066] ?photo= accepts 1..N only; out-of-range and non-numeric values are ignored", () => {
    expect(parsePhotoParam("3", 14)).toBe(2);
    expect(parsePhotoParam("1", 14)).toBe(0);
    expect(parsePhotoParam("15", 14)).toBeNull();
    expect(parsePhotoParam("0", 14)).toBeNull();
    expect(parsePhotoParam("2.5", 14)).toBeNull();
    expect(parsePhotoParam("abc", 14)).toBeNull();
    expect(parsePhotoParam(null, 14)).toBeNull();
  });
});
