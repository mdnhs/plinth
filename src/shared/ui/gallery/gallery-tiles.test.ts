import { describe, expect, it } from "vitest";
import { galleryTiles, parsePhotoParam } from "./gallery-tiles";

// The shared gallery is tested where it lives (Task 1 review M5); Experience (EXP-065/066) and Projects (PRJ-066/067)
// both render it.
describe("shared gallery tiles and ?photo=", () => {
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
