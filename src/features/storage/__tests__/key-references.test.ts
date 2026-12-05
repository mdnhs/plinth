import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import {
  REQUIRED_UPLOAD_KEY_SOURCES,
  isUploadKeyReferencedAnywhere,
  registerUploadKeyReferenceSource,
} from "../server/key-references";

const db = {} as Db;
const no = async () => false;

afterEach(() => {
  for (const name of REQUIRED_UPLOAD_KEY_SOURCES) registerUploadKeyReferenceSource(name, null);
});

function registerAll(overrides: Partial<Record<string, (db: Db, key: string) => Promise<boolean>>> = {}) {
  for (const name of REQUIRED_UPLOAD_KEY_SOURCES) registerUploadKeyReferenceSource(name, overrides[name] ?? no);
}

describe("upload key reference registry", () => {
  it("[EXP-005] a key is free only when every required source answers no", async () => {
    expect([...REQUIRED_UPLOAD_KEY_SOURCES].sort()).toEqual(["experience", "profile", "site-settings"]);
    registerAll();
    expect(await isUploadKeyReferencedAnywhere(db, "k")).toBe(false);
    registerAll({ experience: async (_db, key) => key === "k" });
    expect(await isUploadKeyReferencedAnywhere(db, "k")).toBe(true);
    expect(await isUploadKeyReferencedAnywhere(db, "other")).toBe(false);
  });

  it("[EXP-005] a failing source or a missing required source counts as referenced", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerAll({
      profile: async () => {
        throw new Error("db down");
      },
    });
    expect(await isUploadKeyReferencedAnywhere(db, "k")).toBe(true);
    registerAll();
    registerUploadKeyReferenceSource("experience", null);
    expect(await isUploadKeyReferencedAnywhere(db, "k")).toBe(true);
    log.mockRestore();
  });
});
