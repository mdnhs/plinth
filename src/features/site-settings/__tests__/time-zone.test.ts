import { describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { readSiteTimeZone } = await import("../server/time-zone");

/** A database double whose settings read answers `rows` (no connection). */
const dbWith = (rows: { timeZone: string | null }[]) =>
  ({ select: () => ({ from: () => ({ where: async () => rows }) }) }) as unknown as Db;

describe("readSiteTimeZone", () => {
  it("[BLG-004] answers UTC with no settings row, an empty column or an unknown stored zone", async () => {
    expect(await readSiteTimeZone(dbWith([]))).toBe("UTC");
    expect(await readSiteTimeZone(dbWith([{ timeZone: null }]))).toBe("UTC");
    expect(await readSiteTimeZone(dbWith([{ timeZone: "Mars/Olympus" }]))).toBe("UTC");
  });

  it("[BLG-004] answers a stored zone in its canonical spelling", async () => {
    expect(await readSiteTimeZone(dbWith([{ timeZone: "asia/dhaka" }]))).toBe("Asia/Dhaka");
  });
});
