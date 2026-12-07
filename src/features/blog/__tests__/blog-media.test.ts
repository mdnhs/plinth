import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { InvalidMediaError, StorageNotConfiguredError } from "@/features/storage";
import { createFakeStorage, type FakeStorage } from "@/features/storage/testing";
import { postMediaProcessInputSchema } from "../schemas/post";
import { postSnapshotKeys } from "../server/key-references";
import {
  BLOG_COVER_MIN_WIDTH,
  BLOG_MEDIA_MAX_BYTES,
  cleanupBlogMedia,
  processBlogMedia,
  type BlogMediaKind,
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

const notReferenced = { isReferenced: async () => false };

async function put(storage: FakeStorage, ext: string, body: Uint8Array | string): Promise<string> {
  const key = uploadKey(ext);
  await storage.put(
    key,
    typeof body === "string" ? new TextEncoder().encode(body) : body,
    "application/octet-stream",
  );
  return key;
}

const run = (
  storage: FakeStorage,
  kind: BlogMediaKind,
  key: string,
  deps: { isReferenced: (key: string) => Promise<boolean> } = notReferenced,
) => processBlogMedia({ key, kind }, { storage, ...deps });

async function failure(promise: Promise<unknown>): Promise<InvalidMediaError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(InvalidMediaError);
  return error as InvalidMediaError;
}

describe("blog media pipeline", () => {
  it("[BLG-013] covers and inline images produce -w480, -w960 and -w1600 WebP variants and the original is deleted", async () => {
    for (const kind of ["cover", "inline"] as const) {
      const storage = createFakeStorage();
      const key = await put(storage, "png", await png(2400, 1600));
      const result = await run(storage, kind, key);
      const base = key.replace(/\.png$/, "");
      expect(result.variants).toEqual([
        { key: `${base}-w480.webp`, width: 480, height: 320 },
        { key: `${base}-w960.webp`, width: 960, height: 640 },
        { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
      ]);
      expect(result.key).toBe(`${base}-w1600.webp`);
      const meta = await sharp((await storage.get(result.key))!.body).metadata();
      expect([meta.format, meta.width]).toEqual(["webp", 1600]);
      expect([...storage.objects.keys()].sort()).toEqual(result.variants.map((v) => v.key).sort());
    }
  });

  it("[BLG-013] inline images are never upscaled and have no minimum width", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(300, 200));
    const result = await run(storage, "inline", key);
    expect(result.variants.map((v) => [v.width, v.height])).toEqual([
      [300, 200],
      [300, 200],
      [300, 200],
    ]);
  });

  it("[BLG-013] a share image produces one 1200x630 crop", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(1500, 1500));
    const result = await run(storage, "og", key);
    expect(result.variants).toHaveLength(1);
    expect(result.key).toMatch(/-og\.webp$/);
    const meta = await sharp((await storage.get(result.key))!.body).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
  });

  it("[BLG-013] a cover under 1200 px wide is refused with the cover message and deleted; 1200 px passes", async () => {
    expect(BLOG_COVER_MIN_WIDTH).toBe(1200);
    const storage = createFakeStorage();
    const narrow = await put(storage, "png", await png(1199, 800));
    const error = await failure(run(storage, "cover", narrow));
    expect(error.reason).toBe("too_small");
    expect(error.message).toBe("Use an image at least 1200 px wide");
    expect(await storage.get(narrow)).toBeNull();
    const exact = await put(storage, "png", await png(1200, 800));
    await expect(run(storage, "cover", exact)).resolves.toMatchObject({ kind: "cover" });
  });

  it("[BLG-013] covers and inline images are limited to 5 MB and share images to 10 MB", async () => {
    expect(BLOG_MEDIA_MAX_BYTES).toEqual({
      cover: 5 * 1024 * 1024,
      inline: 5 * 1024 * 1024,
      og: 10 * 1024 * 1024,
    });
    const storage = createFakeStorage();
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(await png(1, 1));
    for (const kind of ["cover", "inline"] as const) {
      const key = await put(storage, "png", big);
      expect((await failure(run(storage, kind, key))).reason).toBe("too_large");
      expect(await storage.get(key)).toBeNull();
    }
  });

  it("[BLG-013] SVG markup is refused by its magic bytes and deleted; the route refuses .svg keys", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900"/></svg>';
    for (const kind of ["cover", "inline", "og"] as const) {
      const storage = createFakeStorage();
      const key = await put(storage, "png", svg);
      expect((await failure(run(storage, kind, key))).reason).toBe("invalid_type");
      expect(storage.objects.size, kind).toBe(0);
    }
    const svgKey = "uploads/2026/00000000-0000-4000-8000-000000000999.svg";
    expect(postMediaProcessInputSchema.safeParse({ kind: "cover", key: svgKey }).success).toBe(
      false,
    );
    const pdfKey = "uploads/2026/00000000-0000-4000-8000-000000000999.pdf";
    expect(postMediaProcessInputSchema.safeParse({ kind: "inline", key: pdfKey }).success).toBe(
      false,
    );
  });

  it("[BLG-013] metadata (EXIF, GPS) is stripped from every variant", async () => {
    const storage = createFakeStorage();
    const jpeg = new Uint8Array(
      await sharp({ create: { width: 1300, height: 900, channels: 3, background: "#888" } })
        .jpeg()
        .withExif({ IFD0: { Copyright: "secret-owner" }, IFD3: { GPSLatitudeRef: "N" } })
        .toBuffer(),
    );
    const key = await put(storage, "jpg", jpeg);
    const result = await run(storage, "cover", key);
    for (const variant of result.variants) {
      const meta = await sharp((await storage.get(variant.key))!.body).metadata();
      expect(meta.exif).toBeUndefined();
    }
  });

  it("[BLG-013] an invalid object another feature still stores is kept", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(800, 600));
    await failure(run(storage, "cover", key, { isReferenced: async (k) => k === key }));
    expect(await storage.get(key)).not.toBeNull();
  });

  it("[BLG-014] processing without configured storage throws storage_not_configured", async () => {
    await expect(
      processBlogMedia(
        { key: uploadKey("png"), kind: "cover" },
        {
          getStorage: async () => {
            throw new StorageNotConfiguredError();
          },
        },
      ),
    ).rejects.toBeInstanceOf(StorageNotConfiguredError);
  });

  it("[BLG-015] a post holds its cover with variants, its share image and each inline image with its sibling widths", () => {
    const base = "uploads/2026/00000000-0000-4000-8000-0000000000a1";
    const inline = "uploads/2026/00000000-0000-4000-8000-0000000000b2";
    const keys = postSnapshotKeys({
      coverKey: `${base}-w1600.webp`,
      coverVariants: [{ key: `${base}-w480.webp`, width: 480, height: 320 }],
      ogImageKey: `${base}-og.webp`,
      body: {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: {
              src: `${inline}-w1600.webp`,
              alt: "x",
              width: 10,
              height: 10,
              decorative: false,
            },
          },
        ],
      },
    });
    expect([...keys].sort()).toEqual(
      [
        `${base}-w1600.webp`,
        `${base}-w480.webp`,
        `${base}-og.webp`,
        `${inline}-w480.webp`,
        `${inline}-w960.webp`,
        `${inline}-w1600.webp`,
      ].sort(),
    );
  });

  it("[BLG-015] cleanup deletes only dropped, unreferenced keys and never throws", async () => {
    const storage = createFakeStorage();
    for (const k of ["a", "b", "c"]) await storage.put(k, new Uint8Array([1]), "image/webp");
    await cleanupBlogMedia(["a", "b", "c"], new Set(["a"]), {
      storage,
      isReferenced: async (k) => k === "b",
    });
    expect([...storage.objects.keys()].sort()).toEqual(["a", "b"]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      cleanupBlogMedia(["b"], new Set(), {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      }),
    ).resolves.toBeUndefined();
    expect(await storage.get("b")).not.toBeNull();
    storage.delete = async () => {
      throw new Error("r2 down");
    };
    await expect(
      cleanupBlogMedia(["b"], new Set(), { storage, ...notReferenced }),
    ).resolves.toBeUndefined();
    log.mockRestore();
  });
});
