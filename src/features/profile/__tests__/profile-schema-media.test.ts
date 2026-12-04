import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { generateKey, presignBodySchema } from "@/features/storage";
import { createFakeStorage } from "@/features/storage/testing";
import { PROFILE_DEFAULTS } from "@/server/db/seed";
import {
  coverBgConfigSchema,
  profileEditableSchema,
  socialLinkSchema,
} from "../schemas/profile";
import {
  InvalidMediaError,
  detectMagicBytes,
  processUploadedProfileMedia,
} from "../server/media";

async function makePng(width: number, height: number): Promise<Uint8Array> {
  const buf = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 22, g: 163, b: 74, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buf);
}

describe("profile schemas & media pipeline", () => {
  it("[PRO-006] coverBgConfig validates slug, sliders 0..100, and boolean toggles", () => {
    expect(
      coverBgConfigSchema.safeParse({
        useBrandColors: true,
        speed: 40,
        intensity: 70,
        pauseOffscreen: true,
      }).success,
    ).toBe(true);
    expect(
      coverBgConfigSchema.safeParse({
        useBrandColors: true,
        speed: 101,
        intensity: 70,
        pauseOffscreen: true,
      }).success,
    ).toBe(false);
    expect(
      profileEditableSchema.safeParse({ ...PROFILE_DEFAULTS, coverBgKey: "InvalidKey" }).success,
    ).toBe(false);
  });

  it("[PRO-007] socialLinks validates supported platforms, URLs, emails and 10-link cap", () => {
    expect(
      socialLinkSchema.safeParse({
        id: "gh",
        platform: "github",
        url: "https://github.com/alexrivera",
        enabled: true,
      }).success,
    ).toBe(true);
    expect(
      socialLinkSchema.safeParse({
        id: "gh",
        platform: "github",
        url: "javascript:alert(1)",
        enabled: true,
      }).success,
    ).toBe(false);
    expect(
      socialLinkSchema.safeParse({
        id: "em",
        platform: "email",
        url: "hello@alexrivera.dev",
        enabled: true,
      }).success,
    ).toBe(true);
    expect(
      socialLinkSchema.safeParse({
        id: "em",
        platform: "email",
        url: "not-an-email",
        enabled: true,
      }).success,
    ).toBe(false);
    const eleven = Array.from({ length: 11 }, (_, i) => ({
      id: `s-${i}`,
      platform: "website" as const,
      url: `https://example.com/${i}`,
      enabled: true,
    }));
    expect(profileEditableSchema.safeParse({ ...PROFILE_DEFAULTS, socialLinks: eleven }).success).toBe(
      false,
    );
  });

  it("[PRO-010] presign accepts application/pdf alongside raster images while still rejecting svg", () => {
    expect(
      presignBodySchema.safeParse({ contentType: "application/pdf", size: 184 * 1024 }).success,
    ).toBe(true);
    expect(presignBodySchema.safeParse({ contentType: "image/svg+xml", size: 100 }).success).toBe(
      false,
    );
    expect(generateKey("application/pdf", new Date("2026-06-01T00:00:00Z"))).toMatch(
      /^uploads\/2026\/[0-9a-f-]{36}\.pdf$/,
    );
  });

  it("[PRO-011] [PRO-012] verifies magic bytes, rejects spoofed or undersized uploads, and creates 128/256/512 WebP variants", async () => {
    expect(detectMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe("pdf");
    expect(detectMagicBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e]))).toBeNull();

    const fake = createFakeStorage();

    // Spoofed SVG masquerading as PNG -> deleted & rejected
    const spoofKey = "uploads/2026/spoof.png";
    await fake.put(
      spoofKey,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      "image/png",
    );
    const spoofErr = await processUploadedProfileMedia(fake, {
      key: spoofKey,
      kind: "avatar",
    }).catch((e) => e);
    expect(spoofErr).toBeInstanceOf(InvalidMediaError);
    expect((spoofErr as InvalidMediaError).reason).toBe("invalid_type");
    expect(await fake.get(spoofKey)).toBeNull();

    // Undersized 200x200 image -> deleted & rejected (< 400x400)
    const smallKey = "uploads/2026/small.png";
    await fake.put(smallKey, await makePng(200, 200), "image/png");
    const smallErr = await processUploadedProfileMedia(fake, {
      key: smallKey,
      kind: "avatar",
    }).catch((e) => e);
    expect(smallErr).toBeInstanceOf(InvalidMediaError);
    expect((smallErr as InvalidMediaError).reason).toBe("too_small");
    expect(await fake.get(smallKey)).toBeNull();

    // Valid 480x480 image -> produces 128/256/512 square WebP variants
    const validKey = "uploads/2026/valid.png";
    await fake.put(validKey, await makePng(480, 480), "image/png");
    const processed = await processUploadedProfileMedia(fake, { key: validKey, kind: "avatar" });
    expect(processed.kind).toBe("avatar");
    if (processed.kind === "avatar") {
      expect(processed.width).toBe(480);
      expect(processed.height).toBe(480);
      expect(processed.variants.map((v) => v.width)).toEqual([128, 256, 512]);
      for (const variant of processed.variants) {
        const stored = await fake.get(variant.key);
        expect(stored?.contentType).toBe("image/webp");
        const meta = await sharp(stored!.body).metadata();
        expect(meta.format).toBe("webp");
        expect(meta.width).toBe(variant.width);
        expect(meta.height).toBe(variant.width);
      }
    }

    // Valid PDF resume
    const pdfKey = "uploads/2026/resume.pdf";
    await fake.put(pdfKey, new TextEncoder().encode("%PDF-1.7\nhello"), "application/pdf");
    const pdfRes = await processUploadedProfileMedia(fake, {
      key: pdfKey,
      kind: "resume",
      fileName: "Alex_Rivera_Resume.pdf",
    });
    expect(pdfRes.kind).toBe("resume");
    if (pdfRes.kind === "resume") {
      expect(pdfRes.fileName).toBe("Alex_Rivera_Resume.pdf");
      expect(pdfRes.sizeBytes).toBeGreaterThan(5);
    }
  });
});
