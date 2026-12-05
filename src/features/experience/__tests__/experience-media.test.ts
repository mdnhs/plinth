import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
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

const svgText = (inner: string, attrs = 'width="64" height="32" viewBox="0 0 64 32"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attrs}>${inner}</svg>`;
const SAFE_SVG = svgText('<rect width="64" height="32" fill="#0a7"/><circle cx="16" cy="16" r="8" fill="url(#g)"/>');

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

  it("[EXP-011] a logo produces square -w128 and -w256 cover crops", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "png", await png(600, 300));
    const result = await run(storage, "logo", key);
    expect(result.variants.map((v) => [v.key.endsWith(`-w${v.width}.webp`), v.width, v.height])).toEqual([
      [true, 128, 128],
      [true, 256, 256],
    ]);
    expect(result.key).toBe(result.variants[1]!.key);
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

  it("[EXP-010] an SVG logo is rasterised to WebP variants and the SVG is deleted", async () => {
    const storage = createFakeStorage();
    const key = await put(storage, "svg", SAFE_SVG.replace("<rect", '<defs><linearGradient id="g"/></defs><rect'));
    const result = await run(storage, "logo", key);
    expect(result.variants.map((v) => [v.width, v.height])).toEqual([
      [128, 128],
      [256, 256],
    ]);
    // The drawing is rendered at the needed size (sharp, not an upscaled 32 px bitmap).
    expect(Math.min(result.width, result.height)).toBeGreaterThanOrEqual(256);
    expect(await storage.get(key)).toBeNull();
    for (const [stored, object] of storage.objects) {
      expect(stored.endsWith(".webp")).toBe(true);
      expect(object.contentType).toBe("image/webp");
      expect((await sharp(object.body).metadata()).format).toBe("webp");
    }
  });

  it("[EXP-010] an editor-exported SVG (XML declaration, comment, public DOCTYPE) is rasterised", async () => {
    const storage = createFakeStorage();
    const exported =
      '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generator: Adobe Illustrator 27.0 -->\n' +
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
      svgText(
        '<style>.st0{fill:#123456;}</style><rect class="st0" width="64" height="32"/>',
        'version="1.1" xml:space="preserve" viewBox="0 0 64 32"',
      );
    const key = await put(storage, "svg", exported);
    const result = await run(storage, "logo", key);
    expect(result.variants).toHaveLength(2);
    expect(await storage.get(key)).toBeNull();
  });

  it("[EXP-010] a hostile SVG (script, event handler, external href) is refused and deleted", async () => {
    const storage = createFakeStorage();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const hostile = svgText(
      '<script>alert(document.cookie)</script><rect width="10" height="10" onload="alert(1)"/>' +
        '<image href="https://evil.example/track.png" width="10" height="10"/>',
    );
    const key = await put(storage, "svg", hostile);
    expect(await reason(run(storage, "logo", key))).toBe("invalid_type");
    expect(await storage.get(key)).toBeNull();
    expect(storage.objects.size).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("[EXP-010] each scriptable or external SVG feature on its own is refused", async () => {
    const cases = [
      svgText("<script>1</script>"),
      svgText('<g onclick="x()"><rect width="1" height="1"/></g>'),
      svgText('<use xlink:href="https://evil.example/a.svg#x"/>'),
      svgText('<image href="file:///etc/passwd" width="1" height="1"/>'),
      svgText('<image href="data:image/png;base64,AAAA" width="1" height="1"/>'),
      svgText('<rect width="1" height="1" fill="url(https://evil.example/p)"/>'),
      svgText('<style>@import url("https://evil.example/x.css");</style>'),
      svgText('<foreignObject width="1" height="1"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>'),
      `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaa">]>${svgText("<text>&a;</text>")}`,
      `<?xml-stylesheet href="https://evil.example/x.css"?>${svgText("")}`,
    ];
    for (const body of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      expect(await reason(run(storage, "logo", key)), body).toBe("invalid_type");
      expect(storage.objects.size, body).toBe(0);
    }
  });

  it("[EXP-010] an SVG uploaded as a photo or a share image is refused and deleted", async () => {
    for (const kind of ["photo", "og"] as const) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", SAFE_SVG);
      expect(await reason(run(storage, kind, key))).toBe("invalid_type");
      expect(storage.objects.size).toBe(0);
    }
    // SVG markup hidden behind a raster extension is refused too.
    const storage = createFakeStorage();
    const key = await put(storage, "png", SAFE_SVG);
    expect(await reason(run(storage, "logo", key))).toBe("invalid_type");
    expect(storage.objects.size).toBe(0);
  });

  it("[EXP-010] an SVG that cannot be rasterised, is oversize or claims a huge canvas is refused and deleted", async () => {
    const cases: [string, Uint8Array | string][] = [
      ["malformed", '<svg xmlns="http://www.w3.org/2000/svg"><rect'],
      ["not utf-8", new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0xff, 0xfe, 0x3e])],
      ["not svg", "<html><body>hi</body></html>"],
      ["oversize", svgText(`<!-- ${"x".repeat(1024 * 1024)} -->`)],
      ["huge canvas", svgText('<rect width="1" height="1"/>', 'width="100000" height="100000"')],
    ];
    for (const [label, body] of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      const why = await reason(run(storage, "logo", key));
      expect(["invalid_type", "too_large", "corrupt"], label).toContain(why);
      expect(storage.objects.size, label).toBe(0);
    }
  });

  it("[EXP-010] the SVG original is deleted even when the reference lookup fails", async () => {
    const storage = createFakeStorage();
    const failing = {
      isReferenced: async () => {
        throw new Error("db down");
      },
    };
    const ok = await put(storage, "svg", SAFE_SVG);
    await run(storage, "logo", ok, failing);
    expect(await storage.get(ok)).toBeNull();
    const bad = await put(storage, "svg", svgText("<script>1</script>"));
    await run(storage, "logo", bad, failing).catch(() => {});
    expect(await storage.get(bad)).toBeNull();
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
