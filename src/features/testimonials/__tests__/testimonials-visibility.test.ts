import { describe, expect, it } from "vitest";
import { visibleTestimonials } from "../lib/visibility";

describe("testimonials visibility", () => {
  it("[TST-008] only visible testimonials remain, in position order, and the input is not changed", () => {
    const list = [
      { authorName: "C", visible: true, position: 2 },
      { authorName: "Hidden", visible: false, position: 0 },
      { authorName: "A", visible: true, position: 1 },
    ];
    const copy = structuredClone(list);
    expect(visibleTestimonials(list).map((t) => t.authorName)).toEqual(["A", "C"]);
    expect(list).toEqual(copy);
    expect(visibleTestimonials([])).toEqual([]);
    expect(visibleTestimonials([{ visible: false, position: 0 }])).toEqual([]);
  });
});
