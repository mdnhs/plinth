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

function registerAll(
  overrides: Partial<Record<string, (db: Db, key: string) => Promise<boolean>>> = {},
) {
  for (const name of REQUIRED_UPLOAD_KEY_SOURCES)
    registerUploadKeyReferenceSource(name, overrides[name] ?? no);
}

describe("upload key reference registry", () => {
  it("[EXP-005] a key is free only when every required source answers no", async () => {
    expect([...REQUIRED_UPLOAD_KEY_SOURCES].sort()).toEqual([
      "blog",
      "education",
      "experience",
      "pages",
      "profile",
      "projects",
      "site-settings",
      "tech-stack",
      "testimonials",
    ]);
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

  it("[PRJ-013] the projects source is required: a key a project holds, or a missing projects source, is never free", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("projects");
    registerAll({ projects: async (_db, key) => key === "cover" });
    expect(await isUploadKeyReferencedAnywhere(db, "cover")).toBe(true);
    expect(await isUploadKeyReferencedAnywhere(db, "other")).toBe(false);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerUploadKeyReferenceSource("projects", null);
    expect(await isUploadKeyReferencedAnywhere(db, "other")).toBe(true);
    log.mockRestore();
  });

  it("[PGS-007] the pages source is required: a key a page body holds, or a missing pages source, is never free", async () => {
    expect(REQUIRED_UPLOAD_KEY_SOURCES).toContain("pages");
    registerAll({ pages: async (_db, key) => key === "body-image" });
    expect(await isUploadKeyReferencedAnywhere(db, "body-image")).toBe(true);
    expect(await isUploadKeyReferencedAnywhere(db, "other")).toBe(false);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerUploadKeyReferenceSource("pages", null);
    expect(await isUploadKeyReferencedAnywhere(db, "other")).toBe(true);
    log.mockRestore();
  });
});
