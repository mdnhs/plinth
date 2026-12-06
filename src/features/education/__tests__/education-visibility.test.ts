import { describe, expect, it } from "vitest";
import { visibleEducation } from "../lib/visibility";

describe("education visibility", () => {
  it("[EDU-008] only visible entries remain, in position order, and the input is not changed", () => {
    const list = [
      { degree: "C", visible: true, position: 2 },
      { degree: "Hidden", visible: false, position: 0 },
      { degree: "A", visible: true, position: 1 },
    ];
    const copy = structuredClone(list);
    expect(visibleEducation(list).map((e) => e.degree)).toEqual(["A", "C"]);
    expect(list).toEqual(copy);
    expect(visibleEducation([])).toEqual([]);
    expect(visibleEducation([{ visible: false, position: 0 }])).toEqual([]);
  });
});
