import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { InvalidMediaError, StorageNotConfiguredError } from "@/features/storage";
import { createFakeStorage, type FakeStorage } from "@/features/storage/testing";
import {
  cleanupTechStackMedia,
  TECH_STACK_LOGO_MAX_BYTES,
  processTechStackMedia,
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

const run = (
  storage: FakeStorage,
  key: string,
  deps: { isReferenced: (key: string) => Promise<boolean> } = notReferenced,
) => processTechStackMedia({ key, kind: "logo" }, { storage, ...deps });

async function failure(promise: Promise<unknown>): Promise<InvalidMediaError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(InvalidMediaError);
  return error as InvalidMediaError;
}

describe("tech stack logo pipeline", () => {
  it("[TEC-013] a logo produces the -w128 and -w256 WebP squares with the whole logo contained", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(600, 200));
    const result = await run(storage, key);
    const base = key.replace(/\.png$/, "");
    expect(result.variants).toEqual([
      { key: `${base}-w128.webp`, width: 128, height: 128 },
      { key: `${base}-w256.webp`, width: 256, height: 256 },
    ]);
    expect(result.key).toBe(`${base}-w256.webp`);
    for (const variant of result.variants) {
      const stored = await storage.get(variant.key);
      const meta = await sharp(stored!.body).metadata();
      expect([stored?.contentType, meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual([
        "image/webp",
        "webp",
        variant.width,
        variant.height,
        true,
      ]);
    }
  });

  it("[TEC-013] the original is deleted after success and a failed variant write removes everything written", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(300, 300));
    const result = await run(storage, key);
    expect([...storage.objects.keys()].sort()).toEqual(result.variants.map((v) => v.key).sort());

    const failing = createFakeStorage();
    const second = await put(failing, "png", await png(300, 300));
    const realPut = failing.put.bind(failing);
    let puts = 0;
    failing.put = async (k, body, type) => {
      puts += 1;
      if (puts === 2) throw new Error("r2 down");
      return realPut(k, body, type);
    };
    await expect(run(failing, second)).rejects.toThrow("r2 down");
    expect([...failing.objects.keys()]).toEqual([]);
  });

  it("[TEC-012] SVG markup and spoofed content are refused by magic bytes and deleted", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><rect width="64" height="32"/></svg>';
    const storage = createFakeStorage();
    for (const body of [svg, "<html><script>alert(1)</script></html>"]) {
      const key = await put(storage, "png", body);
      const error = await failure(run(storage, key));
      expect([error.reason, error.message]).toEqual([
        "invalid_type",
        "Please upload an SVG, PNG, JPG or WebP logo.",
      ]);
    }
    expect(storage.objects.size).toBe(0);
  });

  it("[TEC-012] a logo is limited to 5 MB", async () => {
    expect(TECH_STACK_LOGO_MAX_BYTES).toBe(5 * 1024 * 1024);
    const storage = createFakeStorage();
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(await png(1, 1));
    const key = await put(storage, "png", big);
    const error = await failure(run(storage, key));
    expect([error.reason, error.message]).toEqual(["too_large", "File must be smaller than 5 MB."]);
    expect(await storage.get(key)).toBeNull();
  });

  it("[TEC-012] images above 40 megapixels are refused before decoding", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await pngWithClaimedSize(8000, 6000));
    expect((await failure(run(storage, key))).reason).toBe("too_large");
    expect(await storage.get(key)).toBeNull();
  });

  it("[TEC-012] metadata (EXIF, GPS) is stripped from every variant", async () => {
    const storage = createFakeStorage();
    const jpeg = new Uint8Array(
      await sharp({ create: { width: 400, height: 400, channels: 3, background: "#888" } })
        .jpeg()
        .withExif({ IFD0: { Copyright: "secret-owner" }, IFD3: { GPSLatitudeRef: "N" } })
        .toBuffer(),
    );
    const key = await put(storage, "jpg", jpeg);
    const result = await run(storage, key);
    for (const variant of result.variants) {
      const meta = await sharp((await storage.get(variant.key))!.body).metadata();
      expect(meta.exif).toBeUndefined();
    }
  });

  it("[TEC-012] an invalid object another feature still stores is kept", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", "not an image");
    await failure(run(storage, key, { isReferenced: async (k) => k === key }));
    expect(await storage.get(key)).not.toBeNull();
  });

  it("[TEC-014] processing without configured storage throws storage_not_configured", async () => {
    await expect(
      processTechStackMedia(
        { key: uploadKey("png"), kind: "logo" },
        {
          getStorage: async () => {
            throw new StorageNotConfiguredError();
          },
        },
      ),
    ).rejects.toBeInstanceOf(StorageNotConfiguredError);
  });

  it("[TEC-015] cleanup deletes only dropped, unreferenced keys and never throws", async () => {
    const storage = createFakeStorage();
    for (const k of ["a", "b", "c", "d"]) await storage.put(k, new Uint8Array([1]), "image/webp");
    await cleanupTechStackMedia(["a", "b", "c", "d"], new Set(["a"]), {
      storage,
      isReferenced: async (k) => k === "b",
    });
    expect([...storage.objects.keys()].sort()).toEqual(["a", "b"]);

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await storage.put("e", new Uint8Array([1]), "image/webp");
    await expect(
      cleanupTechStackMedia(["e"], new Set(), {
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
      cleanupTechStackMedia(["e"], new Set(), { storage, ...notReferenced }),
    ).resolves.toBeUndefined();
    await expect(
      cleanupTechStackMedia(["e"], new Set(), {
        getStorage: async () => {
          throw new StorageNotConfiguredError();
        },
      }),
    ).resolves.toBeUndefined();
    log.mockRestore();
  });
});
