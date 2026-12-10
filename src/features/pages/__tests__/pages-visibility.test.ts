import { describe, expect, it } from "vitest";
import { isPagePublic, wouldBePublic } from "../lib/visibility";

const doc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }],
};
const empty = { type: "doc", content: [{ type: "paragraph" }] };

describe("pages visibility", () => {
  it("[PGS-008] Privacy and Terms are public while shown and with body text", () => {
    for (const key of ["privacy", "terms"] as const) {
      expect(isPagePublic({ key, visible: true, intro: "", body: doc })).toBe(true);
      expect(isPagePublic({ key, visible: false, intro: "", body: doc })).toBe(false);
      expect(isPagePublic({ key, visible: true, intro: "Intro", body: empty })).toBe(false);
      expect(isPagePublic({ key, visible: true, intro: "Intro", body: null })).toBe(false);
    }
  });

  it("[PGS-008] About is public while shown and with an intro or body text", () => {
    expect(isPagePublic({ key: "about", visible: true, intro: "Hi", body: null })).toBe(true);
    expect(isPagePublic({ key: "about", visible: true, intro: " ", body: doc })).toBe(true);
    expect(isPagePublic({ key: "about", visible: true, intro: " ", body: empty })).toBe(false);
    expect(isPagePublic({ key: "about", visible: false, intro: "Hi", body: doc })).toBe(false);
  });

  it("[PGS-008] the 404 copy is always public and a missing row never is", () => {
    expect(isPagePublic({ key: "not_found", visible: false, intro: "", body: null })).toBe(true);
    expect(isPagePublic(null)).toBe(false);
    expect(isPagePublic(undefined)).toBe(false);
  });

  it("[PGS-008] wouldBePublic is the text half of the rule (the Show on site validation)", () => {
    expect(wouldBePublic({ key: "terms", intro: "", body: doc })).toBe(true);
    expect(wouldBePublic({ key: "terms", intro: "x", body: null })).toBe(false);
    expect(wouldBePublic({ key: "about", intro: "x", body: null })).toBe(true);
  });
});
