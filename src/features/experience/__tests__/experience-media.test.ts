import { crc32 } from "node:zlib";
import sharp, { type Sharp } from "sharp";
import { describe, expect, it } from "vitest";
import { InvalidMediaError } from "@/features/storage";
import { createFakeStorage, type FakeStorage } from "@/features/storage/testing";
import {
  EXPERIENCE_MEDIA_MAX_BYTES,
  processExperienceMedia,
  type ExperienceMediaKind,
} from "../server/media";

let seq = 0;
function uploadKey(ext: string): string {
  seq += 1;
  return `uploads/2026/00000000-0000-4000-8000-${String(seq).padStart(12, "0")}.${ext}`;
}

async function png(width: number, height: number): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp({ create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } } })
      .png()
      .toBuffer(),
  );
}

/** A valid PNG whose header claims `width` x `height` (only the header is real; enough for metadata). */
async function pngWithClaimedSize(width: number, height: number): Promise<Uint8Array> {
  const bytes = await png(1, 1);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint32(16, width);
  view.setUint32(20, height);
  view.setUint32(29, crc32(bytes.subarray(12, 29)));
  return bytes;
}

const notReferenced: { isReferenced: (key: string) => Promise<boolean> } = { isReferenced: async () => false };

async function put(storage: FakeStorage, ext: string, body: Uint8Array | string): Promise<string> {
  const key = uploadKey(ext);
  await storage.put(key, typeof body === "string" ? new TextEncoder().encode(body) : body, "application/octet-stream");
  return key;
}

async function run(storage: FakeStorage, kind: ExperienceMediaKind, key: string, deps = notReferenced) {
  return processExperienceMedia({ key, kind }, { storage, ...deps });
}

async function reason(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(InvalidMediaError);
  return (error as InvalidMediaError).reason;
}

describe("experience media pipeline", () => {
  it("[EXP-011] a photo produces -w480, -w960 and -w1600 WebP variants that fit inside the width", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(2000, 1500));
    const result = await run(storage, "photo", key);
    const base = key.replace(/\.png$/, "");
    expect(result.variants).toEqual([
      { key: `${base}-w480.webp`, width: 480, height: 360 },
      { key: `${base}-w960.webp`, width: 960, height: 720 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1200 },
    ]);
    for (const variant of result.variants) {
      const stored = await storage.get(variant.key);
      expect(stored?.contentType).toBe("image/webp");
      const meta = await sharp(stored!.body).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["webp", variant.width, variant.height]);
    }
    expect(result.key).toBe(result.variants[2]!.key);
    expect([result.width, result.height]).toEqual([2000, 1500]);
  });

  it("[EXP-011] photo variants never upscale a small photo", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(300, 200));
    const result = await run(storage, "photo", key);
    expect(result.variants.map((v) => [v.width, v.height])).toEqual([
      [300, 200],
      [300, 200],
      [300, 200],
    ]);
  });

  it("[EXP-011] a logo produces square -w128 and -w256 variants", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(600, 300));
    const result = await run(storage, "logo", key);
    expect(result.variants.map((v) => [v.key.endsWith(`-w${v.width}.webp`), v.width, v.height])).toEqual([
      [true, 128, 128],
      [true, 256, 256],
    ]);
    expect(result.key).toBe(result.variants[1]!.key);
  });

  it("[EXP-011] a wide logo is contained with transparent padding, never cut", async () => {
    const storage = createFakeStorage();
    // 600x300 opaque blue: contained in 256x256 it is 256x128, centred, with 64 transparent rows above and below.
    const key = await put(storage, "png", await png(600, 300));
    const result = await run(storage, "logo", key);
    const { data, info } = await sharp((await storage.get(result.key))!.body)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
    // The left and right edges of the middle row are opaque: the logo keeps its full width.
    expect([alpha(0, 128), alpha(255, 128), alpha(128, 128)]).toEqual([255, 255, 255]);
    // The padding rows are transparent.
    expect([alpha(128, 0), alpha(128, 255), alpha(0, 10), alpha(255, 245)]).toEqual([0, 0, 0, 0]);
  });

  it("[EXP-011] a share image produces one 1200x630 cover crop", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(1500, 1500));
    const result = await run(storage, "og", key);
    expect(result.variants).toHaveLength(1);
    expect(result.variants[0]).toMatchObject({ width: 1200, height: 630 });
    expect(result.variants[0]!.key).toMatch(/-og\.webp$/);
    const meta = await sharp((await storage.get(result.key))!.body).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
  });

  it("[EXP-011] the original upload is deleted after its variants are written", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(800, 600));
    const result = await run(storage, "photo", key);
    expect(await storage.get(key)).toBeNull();
    expect([...storage.objects.keys()].sort()).toEqual(result.variants.map((v) => v.key).sort());
  });

  it("[EXP-011] a failed variant write removes every variant written and the original", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(800, 600));
    const realPut = storage.put.bind(storage);
    let puts = 0;
    storage.put = async (k, body, type) => {
      puts += 1;
      if (puts === 2) throw new Error("r2 down");
      return realPut(k, body, type);
    };
    await expect(run(storage, "photo", key)).rejects.toThrow("r2 down");
    expect([...storage.objects.keys()]).toEqual([]);
  });

  it("[EXP-010] spoofed content is refused by magic bytes and deleted", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", "<html><script>alert(1)</script></html>");
    expect(await reason(run(storage, "photo", key))).toBe("invalid_type");
    expect(await storage.get(key)).toBeNull();
  });

  it("[EXP-010] photos and logos are limited to 5 MB and share images to 10 MB", async () => {
    expect(EXPERIENCE_MEDIA_MAX_BYTES).toEqual({
      photo: 5 * 1024 * 1024,
      logo: 5 * 1024 * 1024,
      og: 10 * 1024 * 1024,
    });
    const storage = createFakeStorage();
    // A 6 MB object (a valid PNG plus padding): too large for a photo or a logo, within the share image limit.
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(await png(1, 1));
    const photo = await put(storage, "png", big);
    expect(await reason(run(storage, "photo", photo))).toBe("too_large");
    expect(await storage.get(photo)).toBeNull();
    const logo = await put(storage, "png", big);
    expect(await reason(run(storage, "logo", logo))).toBe("too_large");
    const og = await put(storage, "png", big);
    expect((await run(storage, "og", og)).variants).toHaveLength(1);
  });

  it("[EXP-010] images above 40 megapixels are refused before decoding", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await pngWithClaimedSize(8000, 6000));
    expect(await reason(run(storage, "photo", key))).toBe("too_large");
    expect(await storage.get(key)).toBeNull();
  });

  it("[EXP-010] metadata (EXIF, GPS) is stripped from every variant", async () => {
    const storage = createFakeStorage();
    const jpeg = new Uint8Array(
      await sharp({ create: { width: 900, height: 600, channels: 3, background: "#888" } })
        .jpeg()
        .withExif({ IFD0: { Copyright: "secret-owner" }, IFD3: { GPSLatitudeRef: "N" } })
        .toBuffer(),
    );
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const key = await put(storage, "jpg", jpeg);
    const result = await run(storage, "photo", key);
    for (const variant of result.variants) {
      const meta = await sharp((await storage.get(variant.key))!.body).metadata();
      expect(meta.exif).toBeUndefined();
    }
  });

  it("[EXP-010] PNG, JPG and WebP logos produce the square variants", async () => {
    const encode = {
      png: (img: Sharp) => img.png(),
      jpg: (img: Sharp) => img.jpeg(),
      webp: (img: Sharp) => img.webp(),
    };
    for (const [ext, toFormat] of Object.entries(encode)) {
      const storage = createFakeStorage();
      const source = sharp({ create: { width: 512, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
      const key = await put(storage, ext, new Uint8Array(await toFormat(source).toBuffer()));
      const result = await run(storage, "logo", key);
      expect(result.variants.map((v) => [v.width, v.height]), ext).toEqual([
        [128, 128],
        [256, 256],
      ]);
      expect(await storage.get(key), ext).toBeNull();
    }
  });

  it("[EXP-010] SVG markup is refused by magic bytes for every kind and deleted, under a raster or an .svg key", async () => {
    // The server never parses SVG: an SVG logo reaches it only as a PNG rasterised in the admin browser.
    const svg = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><rect width="64" height="32"/></svg>';
    for (const kind of ["photo", "logo", "og"] as const) {
      for (const ext of ["png", "jpg", "webp", "svg"]) {
        const storage = createFakeStorage();
        const key = await put(storage, ext, svg);
        const error = await run(storage, kind, key).catch((e: unknown) => e);
        expect(error, `${kind} ${ext}`).toBeInstanceOf(InvalidMediaError);
        expect((error as InvalidMediaError).reason, `${kind} ${ext}`).toBe("invalid_type");
        expect(storage.objects.size, `${kind} ${ext}`).toBe(0);
      }
    }
  });

  it("[EXP-010] the storage feature exposes no SVG parser or SVG limits", async () => {
    const storageFeature = await import("@/features/storage");
    expect(Object.keys(storageFeature).filter((name) => /svg/i.test(name))).toEqual([]);
  });

  it("[EXP-010] a referenced raster key is never deleted, even when it fails validation", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", "not an image");
    expect(await reason(run(storage, "photo", key, { isReferenced: async (k) => k === key }))).toBe(
      "invalid_type",
    );
    expect(await storage.get(key)).not.toBeNull();
  });
});
