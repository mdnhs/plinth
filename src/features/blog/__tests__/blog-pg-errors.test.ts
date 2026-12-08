import { describe, expect, it } from "vitest";
import { isPinViolation, isSlugViolation } from "../server/pg-errors";

const violation = (constraint: string) =>
  new Error("Failed query", {
    cause: Object.assign(new Error("duplicate key"), { code: "23505", constraint }),
  });

describe("blog unique violations", () => {
  it("[BLG-005] a pin index race is told apart from a slug clash by the constraint name", () => {
    expect(isSlugViolation(violation("blog_post_slug_unique"))).toBe(true);
    expect(isPinViolation(violation("blog_post_slug_unique"))).toBe(false);
    expect(isPinViolation(violation("blog_post_single_pin_idx"))).toBe(true);
    expect(isSlugViolation(violation("blog_post_single_pin_idx"))).toBe(false);
    expect(isSlugViolation(Object.assign(new Error("x"), { code: "23503" }))).toBe(false);
  });
});
