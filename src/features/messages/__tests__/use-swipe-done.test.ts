import { describe, expect, it } from "vitest";
import {
  SWIPE_DONE_RATIO,
  swipeAxis,
  swipeOffset,
  swipeReleases,
} from "../components/admin/use-swipe-done";

describe("swipe to mark done", () => {
  it("[MSG-065] the gesture is decided after 8px: mostly vertical scrolls, mostly horizontal swipes", () => {
    expect(swipeAxis(3, 4)).toBe("pending");
    expect(swipeAxis(-4, 20)).toBe("scroll");
    expect(swipeAxis(-30, 6)).toBe("swipe");
    expect(swipeAxis(25, 2)).toBe("swipe");
  });

  it("[MSG-065] the row follows the finger to the left only, at most its own width", () => {
    expect(swipeOffset(40, 358)).toBe(0);
    expect(swipeOffset(-120, 358)).toBe(-120);
    expect(swipeOffset(-500, 358)).toBe(-358);
  });

  it("[MSG-065] a release past 30% of the width marks done; a shorter swipe snaps back", () => {
    expect(SWIPE_DONE_RATIO).toBe(0.3);
    expect(swipeReleases(-108, 358)).toBe(true);
    expect(swipeReleases(-107, 358)).toBe(false);
    expect(swipeReleases(-20, 358)).toBe(false);
  });
});
