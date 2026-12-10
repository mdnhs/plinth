import { describe, expect, it } from "vitest";
import { SITE_SETTINGS_DEFAULTS } from "@/server/db/seed";
import {
  secretKeyParam,
  secretValueBody,
  settingsPatchSchema,
  toPublicSettings,
  type SiteSettings,
} from "../schemas/settings";

const ok = (patch: Record<string, unknown>) =>
  settingsPatchSchema.safeParse({ version: 1, ...patch }).success;

describe("settings validation", () => {
  it("[SET-001] the default theme is light with the green accent; system stays a valid choice", () => {
    expect(SITE_SETTINGS_DEFAULTS.mode).toBe("light");
    expect(SITE_SETTINGS_DEFAULTS.accent).toBe("green");
    expect(ok({ mode: "system" })).toBe(true);
  });

  it("[SET-003] mode is light, dark or system and accent one of the five accents", () => {
    for (const mode of ["light", "dark", "system"]) expect(ok({ mode })).toBe(true);
    for (const accent of ["green", "blue", "violet", "orange", "rose"])
      expect(ok({ accent })).toBe(true);
    expect(ok({ mode: "sepia" })).toBe(false);
    expect(ok({ accent: "red" })).toBe(false);
  });

  it("[SET-003] title is 1 to 80 characters and description at most 160", () => {
    expect(ok({ title: "a" })).toBe(true);
    expect(ok({ title: "a".repeat(80) })).toBe(true);
    expect(ok({ title: "" })).toBe(false);
    expect(ok({ title: "   " })).toBe(false);
    expect(ok({ title: "a".repeat(81) })).toBe(false);
    expect(ok({ description: "" })).toBe(true);
    expect(ok({ description: "d".repeat(160) })).toBe(true);
    expect(ok({ description: "d".repeat(161) })).toBe(false);
  });

  it("[SET-003] the current version is required, and a patch must change something", () => {
    expect(settingsPatchSchema.safeParse({ title: "x" }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ title: "x", version: -1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ title: "x", version: 1.5 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(ok({ unknownField: 1 })).toBe(false);
  });

  it("[SET-003] version above the Postgres integer range is a validation error, not a 500", () => {
    expect(settingsPatchSchema.safeParse({ title: "x", version: 2_147_483_647 }).success).toBe(
      true,
    );
    expect(settingsPatchSchema.safeParse({ title: "x", version: 2_147_483_648 }).success).toBe(
      false,
    );
  });

  it("[SET-003] empty nested objects do not count as a change", () => {
    expect(settingsPatchSchema.safeParse({ version: 1, storage: {} }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ version: 1, github: {} }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ version: 1, storage: {}, github: {} }).success).toBe(
      false,
    );
    expect(settingsPatchSchema.safeParse({ version: 1, storage: { bucket: null } }).success).toBe(
      true,
    );
  });

  it("[SET-008] storage public base URL must be https without credentials, query or hash", () => {
    expect(ok({ storage: { publicBaseUrl: "https://cdn.example.com/media" } })).toBe(true);
    expect(ok({ storage: { publicBaseUrl: null } })).toBe(true);
    for (const bad of [
      "http://cdn.example.com",
      "ftp://cdn.example.com",
      "cdn.example.com",
      "https://user:pass@cdn.example.com",
      "https://cdn.example.com/?a=1",
      "https://cdn.example.com/#x",
      "javascript:alert(1)",
    ]) {
      expect(ok({ storage: { publicBaseUrl: bad } }), bad).toBe(false);
    }
  });

  it("[SEO-027] the share image key must be a server-generated upload key (no dot segments)", () => {
    const key = "uploads/2026/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b.png";
    expect(ok({ seo: { ogImageKey: key } })).toBe(true);
    expect(ok({ seo: { ogImageKey: null } })).toBe(true);
    for (const bad of ["uploads/../x", "uploads/2026/../../etc.png", "uploads/2026/cover.png"]) {
      expect(ok({ seo: { ogImageKey: bad } }), bad).toBe(false);
    }
  });

  it("[SET-008] bucket follows S3/R2 naming rules", () => {
    for (const good of ["abc", "my-bucket-01", "a".repeat(63)])
      expect(ok({ storage: { bucket: good } }), good).toBe(true);
    for (const bad of [
      "ab",
      "a".repeat(64),
      "My-Bucket",
      "-bucket",
      "bucket-",
      "my_bucket",
      "my.bucket",
      "my bucket",
    ]) {
      expect(ok({ storage: { bucket: bad } }), bad).toBe(false);
    }
  });

  it("[SET-008] account id is 32 hex chars, access key id alphanumeric, github username per GitHub rules", () => {
    expect(ok({ storage: { accountId: "0123456789abcdef0123456789abcdef" } })).toBe(true);
    expect(ok({ storage: { accountId: "not-an-account" } })).toBe(false);
    expect(ok({ storage: { accessKeyId: "AKIAIOSFODNN7EXAMPLE" } })).toBe(true);
    expect(ok({ storage: { accessKeyId: "short" } })).toBe(false);
    expect(ok({ storage: { accessKeyId: "has space in it here" } })).toBe(false);
    expect(ok({ github: { username: "octo-cat" } })).toBe(true);
    expect(ok({ github: { username: "-octo" } })).toBe(false);
    expect(ok({ github: { username: "octo--cat" } })).toBe(false);
    expect(ok({ github: { username: "a".repeat(40) } })).toBe(false);
    // The secret access key is never a settings field (it goes through SET-007).
    expect(ok({ storage: { secretAccessKey: "x".repeat(40) } })).toBe(false);
  });

  it("[SET-007] secret keys come from the allow list and values are non-empty", () => {
    expect(secretKeyParam.safeParse({ key: "github.token" }).success).toBe(true);
    expect(secretKeyParam.safeParse({ key: "storage.r2.secretAccessKey" }).success).toBe(true);
    expect(secretKeyParam.safeParse({ key: "other.key" }).success).toBe(false);
    expect(secretValueBody.safeParse({ value: "v" }).success).toBe(true);
    expect(secretValueBody.safeParse({ value: "" }).success).toBe(false);
    expect(secretValueBody.safeParse({}).success).toBe(false);
  });

  it("[SET-005] the public view is an explicit pick of mode, accent, title and description", () => {
    const full: SiteSettings = {
      mode: "dark",
      accent: "rose",
      accentCustom: null,
      title: "T",
      description: "D",
      contactEmail: null,
      storage: {
        accountId: "a",
        bucket: "b",
        accessKeyId: "c",
        publicBaseUrl: "https://x.example",
      },
      storageCheck: { ok: null, reason: null },
      seo: {
        metaTitle: null,
        ogImageKey: null,
        titleTemplate: null,
        indexingEnabled: true,
        sitemapEnabled: true,
        structuredDataEnabled: true,
        canonicalEnabled: true,
      },
      github: { username: "octo" },
      version: 3,
      updatedAt: new Date(),
    };
    expect(toPublicSettings(full)).toEqual({
      mode: "dark",
      accent: "rose",
      accentCustom: null,
      title: "T",
      description: "D",
    });
  });
});
