import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { InvalidMediaError, StorageNotConfiguredError } from "@/features/storage";
import { createFakeStorage, type FakeStorage } from "@/features/storage/testing";
import {
  cleanupProjectMedia,
  PROJECT_MEDIA_MAX_BYTES,
  processProjectMedia,
  type ProjectMediaKind,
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

async function run(
  storage: FakeStorage,
  kind: ProjectMediaKind,
  key: string,
  deps: { isReferenced: (key: string) => Promise<boolean> } = notReferenced,
) {
  return processProjectMedia({ key, kind }, { storage, ...deps });
}

async function failure(promise: Promise<unknown>): Promise<InvalidMediaError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(InvalidMediaError);
  return error as InvalidMediaError;
}

describe("project media pipeline", () => {
  it("[PRJ-011] a cover produces -w480, -w960 and -w1600 WebP variants that fit inside the width", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(2400, 1600));
    const result = await run(storage, "cover", key);
    const base = key.replace(/\.png$/, "");
    expect(result.variants).toEqual([
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w960.webp`, width: 960, height: 640 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ]);
    for (const variant of result.variants) {
      const stored = await storage.get(variant.key);
      const meta = await sharp(stored!.body).metadata();
      expect([stored?.contentType, meta.format, meta.width]).toEqual([
        "image/webp",
        "webp",
        variant.width,
      ]);
    }
    expect(result.key).toBe(`${base}-w1600.webp`);
    expect([result.width, result.height]).toEqual([2400, 1600]);
  });

  it("[PRJ-011] gallery photos get the same three widths and are never upscaled", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(300, 200));
    const result = await run(storage, "photo", key);
    expect(result.variants.map((v) => [v.key.slice(-10), v.width, v.height])).toEqual([
      ["-w480.webp", 300, 200],
      ["-w960.webp", 300, 200],
      ["w1600.webp", 300, 200],
    ]);
  });

  it("[PRJ-011] a share image produces one 1200x630 cover crop", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(1500, 1500));
    const result = await run(storage, "og", key);
    expect(result.variants).toHaveLength(1);
    expect(result.variants[0]!.key).toMatch(/-og\.webp$/);
    const meta = await sharp((await storage.get(result.key))!.body).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
  });

  it("[PRJ-011] the original is deleted after success and a failed variant write removes everything written", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(1800, 1200));
    const result = await run(storage, "cover", key);
    expect([...storage.objects.keys()].sort()).toEqual(result.variants.map((v) => v.key).sort());

    const failing = createFakeStorage();
    const second = await put(failing, "png", await png(1800, 1200));
    const realPut = failing.put.bind(failing);
    let puts = 0;
    failing.put = async (k, body, type) => {
      puts += 1;
      if (puts === 2) throw new Error("r2 down");
      return realPut(k, body, type);
    };
    await expect(run(failing, "cover", second)).rejects.toThrow("r2 down");
    expect([...failing.objects.keys()]).toEqual([]);
  });

  it("[PRJ-010] a cover narrower than 1600 px is refused with the cover message and deleted", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(1599, 1200));
    const error = await failure(run(storage, "cover", key));
    expect(error.reason).toBe("too_small");
    expect(error.message).toBe("Use an image at least 1600 px wide");
    expect(storage.objects.size).toBe(0);
    // Gallery photos and share images have no minimum width; the aspect ratio is not enforced (OD-147).
    const photo = await put(storage, "png", await png(400, 1200));
    await expect(run(storage, "photo", photo)).resolves.toMatchObject({ kind: "photo" });
    const tall = await put(storage, "png", await png(1600, 3000));
    await expect(run(storage, "cover", tall)).resolves.toMatchObject({ kind: "cover" });
  });

  it("[PRJ-010] covers and photos are limited to 5 MB and share images to 10 MB", async () => {
    expect(PROJECT_MEDIA_MAX_BYTES).toEqual({
      cover: 5 * 1024 * 1024,
      photo: 5 * 1024 * 1024,
      og: 10 * 1024 * 1024,
    });
    const storage = createFakeStorage();
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(await png(1, 1));
    for (const kind of ["cover", "photo"] as const) {
      const key = await put(storage, "png", big);
      expect((await failure(run(storage, kind, key))).reason).toBe("too_large");
      expect(await storage.get(key)).toBeNull();
    }
    const og = await put(storage, "png", big);
    expect((await run(storage, "og", og)).variants).toHaveLength(1);
  });

  it("[PRJ-010] spoofed content and SVG markup are refused by magic bytes and deleted", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><rect width="64" height="32"/></svg>';
    for (const kind of ["cover", "photo", "og"] as const) {
      const storage = createFakeStorage();
      for (const body of [svg, "<html><script>alert(1)</script></html>"]) {
        const key = await put(storage, "png", body);
        expect((await failure(run(storage, kind, key))).reason).toBe("invalid_type");
      }
      expect(storage.objects.size, kind).toBe(0);
    }
  });

  it("[PRJ-010] images above 40 megapixels are refused before decoding", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await pngWithClaimedSize(8000, 6000));
    expect((await failure(run(storage, "cover", key))).reason).toBe("too_large");
    expect(await storage.get(key)).toBeNull();
  });

  it("[PRJ-010] metadata (EXIF, GPS) is stripped from every variant", async () => {
    const storage = createFakeStorage();
    const jpeg = new Uint8Array(
      await sharp({ create: { width: 1700, height: 1100, channels: 3, background: "#888" } })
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

  it("[PRJ-010] an invalid object another feature still stores is kept", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(800, 600));
    await failure(run(storage, "cover", key, { isReferenced: async (k) => k === key }));
    expect(await storage.get(key)).not.toBeNull();
  });

  it("[PRJ-012] processing without configured storage throws storage_not_configured", async () => {
    await expect(
      processProjectMedia(
        { key: uploadKey("png"), kind: "cover" },
        {
          getStorage: async () => {
            throw new StorageNotConfiguredError();
          },
        },
      ),
    ).rejects.toBeInstanceOf(StorageNotConfiguredError);
  });

  it("[PRJ-013] cleanup deletes only dropped, unreferenced keys and never throws", async () => {
    const storage = createFakeStorage();
    for (const k of ["a", "b", "c", "d"]) await storage.put(k, new Uint8Array([1]), "image/webp");
    await cleanupProjectMedia(["a", "b", "c", "d"], new Set(["a"]), {
      storage,
      isReferenced: async (k) => k === "b",
    });
    expect([...storage.objects.keys()].sort()).toEqual(["a", "b"]);

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await storage.put("e", new Uint8Array([1]), "image/webp");
    await expect(
      cleanupProjectMedia(["e"], new Set(), {
        storage,
        isReferenced: async () => {
          throw new Error("db down");
        },
      }),
    ).resolves.toBeUndefined();
    expect(await storage.get("e")).not.toBeNull();
    storage.delete = async () => {
      throw new Error("r2 down");
    };
    await expect(
      cleanupProjectMedia(["e"], new Set(), { storage, ...notReferenced }),
    ).resolves.toBeUndefined();
    await expect(
      cleanupProjectMedia(["e"], new Set(), {
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      }),
    ).resolves.toBeUndefined();
    log.mockRestore();
  });
});
