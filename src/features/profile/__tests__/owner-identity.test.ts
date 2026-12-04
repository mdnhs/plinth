import { describe, expect, it } from "vitest";
import { ownerIdentity } from "../lib/owner-identity";

describe("ownerIdentity", () => {
  it("[PRO-042] takes the name and photo from the published profile", () => {
    expect(
      ownerIdentity({ fullName: "Pat Doe", avatarUrl: "https://cdn.test/a-w512.webp" }, "Site"),
    ).toEqual({
      name: "Pat Doe",
      avatar: { src: "https://cdn.test/a-w512.webp", width: 128, height: 128, alt: "Pat Doe" },
    });
  });

  it("[PRO-042] falls back to the site title and initials with nothing published", () => {
    expect(ownerIdentity(null, "My Site")).toEqual({ name: "My Site", avatar: undefined });
    expect(ownerIdentity({ fullName: "  ", avatarUrl: null }, "My Site").name).toBe("My Site");
  });
});
