import { describe, expect, it } from "vitest";
import {
  originalUploadKeySchema,
  processedImageKeySchema,
  svgUploadKeySchema,
  uploadKeySchema,
} from "../upload-key";

const uuid = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";

describe("upload key schemas", () => {
  it("[MED-004] accept exactly the server-generated key shape (storage-driver.test checks generateKey matches) and its avatar variants", () => {
    for (const ext of ["jpg", "png", "webp", "avif", "pdf"]) {
      const key = `uploads/2026/${uuid}.${ext}`;
      expect(uploadKeySchema.safeParse(key).success).toBe(true);
      expect(originalUploadKeySchema.safeParse(key).success).toBe(true);
    }
    for (const width of [128, 256, 512]) {
      const variant = `uploads/2026/${uuid}-w${width}.webp`;
      expect(uploadKeySchema.safeParse(variant).success).toBe(true);
      // A variant is a derived object, never an upload to process again.
      expect(originalUploadKeySchema.safeParse(variant).success).toBe(false);
    }
  });

  it("[MED-004] reject dot segments, foreign prefixes and free-form names", () => {
    const bad = [
      "uploads/../x",
      "uploads/2026/../../secret.png",
      `uploads/2026/./${uuid}.png`,
      `uploads/2026/${uuid}.png/..`,
      `uploads//${uuid}.png`,
      `/uploads/2026/${uuid}.png`,
      `other/2026/${uuid}.png`,
      "uploads/2026/avatar.png",
      `uploads/2026/${uuid}.svg`,
      `uploads/2026/${uuid}-w128.png`,
      `uploads/2026/${uuid}-w999.webp`,
      `uploads/2026/${uuid}.png\n`,
      `uploads/26/${uuid}.png`,
    ];
    for (const key of bad) {
      expect(uploadKeySchema.safeParse(key).success, key).toBe(false);
      expect(originalUploadKeySchema.safeParse(key).success, key).toBe(false);
    }
  });

  it("[EXP-011] accept the photo, logo and share image variant shapes, and an SVG logo only as a processing input", () => {
    for (const suffix of ["-w128", "-w256", "-w480", "-w960", "-w1600", "-og"]) {
      const variant = `uploads/2026/${uuid}${suffix}.webp`;
      expect(uploadKeySchema.safeParse(variant).success, variant).toBe(true);
      expect(originalUploadKeySchema.safeParse(variant).success, variant).toBe(false);
    }
    for (const bad of [
      `uploads/2026/${uuid}-w1200.webp`,
      `uploads/2026/${uuid}-og.png`,
      `uploads/2026/${uuid}-w480.jpg`,
      `uploads/2026/${uuid}-og-w128.webp`,
    ]) {
      expect(uploadKeySchema.safeParse(bad).success, bad).toBe(false);
    }
    const svg = `uploads/2026/${uuid}.svg`;
    expect(svgUploadKeySchema.safeParse(svg).success).toBe(true);
    // Raw SVG is never a storable key (no stored field accepts it).
    expect(uploadKeySchema.safeParse(svg).success).toBe(false);
    expect(originalUploadKeySchema.safeParse(svg).success).toBe(false);
    for (const bad of [`uploads/2026/${uuid}.png`, `uploads/2026/../${uuid}.svg`, `uploads/2026/x.svg`]) {
      expect(svgUploadKeySchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("[EXP-011] processedImageKeySchema accepts only generated WebP variants", () => {
    for (const suffix of ["-w128", "-w256", "-w512", "-w480", "-w960", "-w1600", "-og"]) {
      expect(processedImageKeySchema.safeParse(`uploads/2026/${uuid}${suffix}.webp`).success, suffix).toBe(true);
    }
    for (const bad of ["png", "webp", "jpg", "pdf", "svg"].map((ext) => `uploads/2026/${uuid}.${ext}`)) {
      expect(processedImageKeySchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});
