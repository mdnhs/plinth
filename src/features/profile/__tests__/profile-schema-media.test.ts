import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { generateKey, presignBodySchema } from "@/features/storage";
import { createFakeStorage } from "@/features/storage/testing";
import { SAMPLE_PROFILE as PROFILE_DEFAULTS } from "@/server/db/seed-sample";
import {
  coverBgConfigSchema,
  mediaProcessInputSchema,
  profileEditableSchema,
  socialLinkSchema,
} from "../schemas/profile";
import {
  InvalidMediaError,
  MAX_AVATAR_INPUT_PIXELS,
  detectMagicBytes,
  processUploadedProfileMedia,
} from "../server/media";

const notReferenced = { isReferenced: async () => false };
let keySeq = 0;
/** A fresh server-shaped upload key (`uploads/<yyyy>/<uuid>.<ext>`). */
function uploadKey(ext: string): string {
  keySeq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(keySeq).padStart(12, "0")}.${ext}`;
}

/** A valid PNG whose header claims `width` x `height` (only the header is real; enough for metadata). */
async function pngWithClaimedSize(width: number, height: number): Promise<Uint8Array> {
  const bytes = new Uint8Array(await sharp({
    create: { width: 1, height: 1, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .png()
    .toBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR data starts at byte 16 (8 signature + 4 length + 4 type); its CRC covers type + data (bytes 12..28).
  view.setUint32(16, width);
  view.setUint32(20, height);
  view.setUint32(29, crc32(bytes.subarray(12, 29)));
  return bytes;
}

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
        url: "https://github.com/example",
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
        url: "hello@example.com",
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
    const spoofKey = uploadKey("png");
    await fake.put(
      spoofKey,
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      "image/png",
    );
    const spoofErr = await processUploadedProfileMedia(
      fake,
      { key: spoofKey, kind: "avatar" },
      notReferenced,
    ).catch((e) => e);
    expect(spoofErr).toBeInstanceOf(InvalidMediaError);
    expect((spoofErr as InvalidMediaError).reason).toBe("invalid_type");
    expect(await fake.get(spoofKey)).toBeNull();

    // Undersized 200x200 image -> deleted & rejected (< 400x400)
    const smallKey = uploadKey("png");
    await fake.put(smallKey, await makePng(200, 200), "image/png");
    const smallErr = await processUploadedProfileMedia(
      fake,
      { key: smallKey, kind: "avatar" },
      notReferenced,
    ).catch((e) => e);
    expect(smallErr).toBeInstanceOf(InvalidMediaError);
    expect((smallErr as InvalidMediaError).reason).toBe("too_small");
    expect(await fake.get(smallKey)).toBeNull();

    // Valid 480x480 image -> produces 128/256/512 square WebP variants
    const validKey = uploadKey("png");
    await fake.put(validKey, await makePng(480, 480), "image/png");
    const processed = await processUploadedProfileMedia(
      fake,
      { key: validKey, kind: "avatar" },
      notReferenced,
    );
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
    const pdfKey = uploadKey("pdf");
    await fake.put(pdfKey, new TextEncoder().encode("%PDF-1.7\nhello"), "application/pdf");
    const pdfRes = await processUploadedProfileMedia(
      fake,
      { key: pdfKey, kind: "resume", fileName: "Owner_Resume.pdf" },
      notReferenced,
    );
    expect(pdfRes.kind).toBe("resume");
    if (pdfRes.kind === "resume") {
      expect(pdfRes.fileName).toBe("Owner_Resume.pdf");
      expect(pdfRes.sizeBytes).toBeGreaterThan(5);
    }
  });
  it("[PRO-011] upload keys in the profile and the process input are server-generated keys only", () => {
    const good = "uploads/2026/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b.png";
    const variant = "uploads/2026/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b-w512.webp";
    const base = { ...PROFILE_DEFAULTS, avatarKey: variant, avatarVariants: [{ width: 512, key: variant }] };
    expect(profileEditableSchema.safeParse(base).success).toBe(true);
    for (const bad of ["uploads/../x", "uploads/2026/../../etc.png", "uploads/2026/avatar.png"]) {
      expect(profileEditableSchema.safeParse({ ...base, avatarKey: bad }).success, bad).toBe(false);
      expect(profileEditableSchema.safeParse({ ...base, resumeKey: bad }).success, bad).toBe(false);
      expect(
        profileEditableSchema.safeParse({ ...base, avatarVariants: [{ width: 128, key: bad }] }).success,
        bad,
      ).toBe(false);
      expect(mediaProcessInputSchema.safeParse({ key: bad, kind: "avatar" }).success, bad).toBe(false);
    }
    expect(mediaProcessInputSchema.safeParse({ key: good, kind: "avatar" }).success).toBe(true);
    // A generated variant is never processed again (it would derive keys outside the schema).
    expect(mediaProcessInputSchema.safeParse({ key: variant, kind: "avatar" }).success).toBe(false);
  });

  it("[PRO-012] the original avatar upload is deleted once its variants are written (EXIF/GPS never stays public)", async () => {
    const fake = createFakeStorage();
    const key = uploadKey("png");
    await fake.put(key, await makePng(480, 480), "image/png");
    const processed = await processUploadedProfileMedia(fake, { key, kind: "avatar" }, notReferenced);
    expect(processed.kind).toBe("avatar");
    expect(await fake.get(key)).toBeNull();
    if (processed.kind === "avatar") {
      expect(processed.key).not.toBe(key);
      for (const variant of processed.variants) expect(await fake.get(variant.key)).not.toBeNull();
    }
  });

  it("[PRO-012] a failed variant write removes the variants already written and the original, then fails", async () => {
    const fake = createFakeStorage();
    const key = uploadKey("png");
    await fake.put(key, await makePng(480, 480), "image/png");
    const realPut = fake.put.bind(fake);
    let puts = 0;
    fake.put = async (k, body, type) => {
      puts += 1;
      if (puts === 2) throw new Error("r2 down");
      return realPut(k, body, type);
    };
    const err = await processUploadedProfileMedia(fake, { key, kind: "avatar" }, notReferenced).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(Error);
    expect([...fake.objects.keys()]).toEqual([]);
  });

  it("[PRO-012] a failed delete of the original after success still returns the variants", async () => {
    const fake = createFakeStorage();
    const key = uploadKey("png");
    await fake.put(key, await makePng(480, 480), "image/png");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fake.delete = async () => {
      throw new Error("r2 down");
    };
    const processed = await processUploadedProfileMedia(fake, { key, kind: "avatar" }, notReferenced);
    expect(processed.kind).toBe("avatar");
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("[PRO-011] a key referenced by the profile or settings is never deleted, even when validation fails", async () => {
    const fake = createFakeStorage();
    const referenced = uploadKey("png");
    await fake.put(referenced, new TextEncoder().encode("not an image"), "image/png");
    const asked: string[] = [];
    const err = await processUploadedProfileMedia(
      fake,
      { key: referenced, kind: "avatar" },
      {
        isReferenced: async (k) => {
          asked.push(k);
          return k === referenced;
        },
      },
    ).catch((e) => e);
    expect((err as InvalidMediaError).reason).toBe("invalid_type");
    expect(asked).toContain(referenced);
    expect(await fake.get(referenced)).not.toBeNull();

    // Also for a resume that is not a PDF, and for a valid avatar (the original is kept when referenced).
    const resume = uploadKey("pdf");
    await fake.put(resume, await makePng(480, 480), "application/pdf");
    await processUploadedProfileMedia(
      fake,
      { key: resume, kind: "resume" },
      { isReferenced: async () => true },
    ).catch(() => {});
    expect(await fake.get(resume)).not.toBeNull();

    const avatar = uploadKey("png");
    await fake.put(avatar, await makePng(480, 480), "image/png");
    await processUploadedProfileMedia(fake, { key: avatar, kind: "avatar" }, { isReferenced: async () => true });
    expect(await fake.get(avatar)).not.toBeNull();

    // When the reference lookup itself fails, nothing is deleted (fail safe).
    const unknown = uploadKey("png");
    await fake.put(unknown, new TextEncoder().encode("junk"), "image/png");
    await processUploadedProfileMedia(
      fake,
      { key: unknown, kind: "avatar" },
      {
        isReferenced: async () => {
          throw new Error("db down");
        },
      },
    ).catch(() => {});
    expect(await fake.get(unknown)).not.toBeNull();
  });

  it("[PRO-011] images above the decode pixel limit are rejected with a validation error before decoding", async () => {
    expect(MAX_AVATAR_INPUT_PIXELS).toBe(40_000_000);
    const fake = createFakeStorage();
    const key = uploadKey("png");
    await fake.put(key, await pngWithClaimedSize(8000, 6000), "image/png");
    const err = await processUploadedProfileMedia(fake, { key, kind: "avatar" }, notReferenced).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(InvalidMediaError);
    expect((err as InvalidMediaError).reason).toBe("too_large");
    expect(await fake.get(key)).toBeNull();
  });
});
