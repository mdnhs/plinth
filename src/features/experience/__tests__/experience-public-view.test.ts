import { describe, expect, it } from "vitest";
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
});
