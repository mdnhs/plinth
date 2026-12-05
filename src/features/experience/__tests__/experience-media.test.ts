import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { InvalidMediaError, sanitizeSvg } from "@/features/storage";
import { createFakeStorage, type FakeStorage } from "@/features/storage/testing";
import {
  EXPERIENCE_MEDIA_MAX_BYTES,
  EXPERIENCE_SVG_MESSAGES,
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

  it("[EXP-010] a Figma-exported logo SVG (clip path, gradient, evenodd paths) is rasterised", async () => {
    const storage = createFakeStorage();
    const figma = `<svg width="120" height="40" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_12_34)">
<path d="M10 10H110V30H10V10Z" fill="#1E1E1E"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M20 15C25 12 35 12 40 15V25H20V15Z" fill="url(#paint0_linear_12_34)"/>
<circle cx="60" cy="20" r="6" stroke="white" stroke-width="2" stroke-opacity="0.8"/>
</g>
<defs>
<linearGradient id="paint0_linear_12_34" x1="20" y1="15" x2="40" y2="25" gradientUnits="userSpaceOnUse">
<stop stop-color="#FF7A00"/>
<stop offset="1" stop-color="#FF0069"/>
</linearGradient>
<clipPath id="clip0_12_34">
<rect width="120" height="40" fill="white"/>
</clipPath>
</defs>
</svg>
`;
    const key = await put(storage, "svg", figma);
    const result = await run(storage, "logo", key);
    expect(result.variants).toHaveLength(2);
    expect(await storage.get(key)).toBeNull();
  });

  it("[EXP-010] an Illustrator-style SVG (XML declaration, comment, public DOCTYPE, xlink, style attributes) is rasterised", async () => {
    const storage = createFakeStorage();
    const exported =
      '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generator: Adobe Illustrator 27.0 -->\n' +
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
      svgText(
        '<defs><rect id="r" width="20" height="10"/></defs><title>Logo</title>' +
          '<g style="fill:#123456;fill-opacity:0.9"><rect width="64" height="32"/></g>' +
          '<use xlink:href="#r" x="4" y="4" style="fill:url(#none)"/>',
        'version="1.1" x="0px" y="0px" xml:space="preserve" viewBox="0 0 64 32"',
      );
    const key = await put(storage, "svg", exported);
    const result = await run(storage, "logo", key);
    expect(result.variants).toHaveLength(2);
  });

  it("[EXP-010] a hostile SVG (script, event handler, external href) is refused with the SVG message and deleted", async () => {
    const storage = createFakeStorage();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const hostile = svgText(
      '<script>alert(document.cookie)</script><rect width="10" height="10" onload="alert(1)"/>' +
        '<image href="https://evil.example/track.png" width="10" height="10"/>',
    );
    const key = await put(storage, "svg", hostile);
    const error = await run(storage, "logo", key).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidMediaError);
    expect((error as InvalidMediaError).reason).toBe("invalid_type");
    expect((error as InvalidMediaError).message).toBe(EXPERIENCE_SVG_MESSAGES.invalid);
    expect(storage.objects.size).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("[EXP-010] every scriptable, external, embedded or escaped SVG payload is refused", async () => {
    const bigPng = Buffer.from(await pngWithClaimedSize(12_000, 12_000)).toString("base64");
    const cases = [
      svgText("<script>1</script>"),
      svgText('<g onclick="x()"><rect width="1" height="1"/></g>'),
      svgText('<use xlink:href="https://evil.example/a.svg#x"/>'),
      svgText('<image href="file:///etc/passwd" width="1" height="1"/>'),
      svgText(`<image href="data:image/png;base64,${bigPng}" width="10" height="10"/>`),
      // Decoy: a quoted `href='#q` inside another attribute must not hide the real href.
      svgText(`<image title=" href='#q" href='data:image/png;base64,${bigPng}' width="10" height="10"/>`),
      svgText(
        '<xi:include xmlns:xi="http://www.w3.org/2001/XInclude" href="data:text/plain,hello" parse="text"/>',
      ),
      svgText('<rect width="1" height="1" fill="url(https://evil.example/p)"/>'),
      svgText('<rect width="1" height="1" style="fill:u\\72l(data:image/png;base64,AAAA)"/>'),
      svgText('<rect width="1" height="1" fill="u\\72l(#a)"/>'),
      svgText('<style>@\\69mport url("https://evil.example/x.css");</style>'),
      svgText('<style>.a{fill:red}</style><rect class="a" width="1" height="1"/>'),
      svgText('<rect width="1" height="1" style="background-image:url(#a)"/>'),
      svgText('<rect width="1" height="1" fill="image(https://evil.example/x.png)"/>'),
      svgText('<foreignObject width="1" height="1"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>'),
      svgText('<rect xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:label="x" width="1" height="1"/>'),
      svgText('<g xml:base="https://evil.example/"><use href="#a"/></g><rect id="a" width="1" height="1"/>'),
      svgText('<filter id="f"><feTurbulence baseFrequency="0.9"/></filter><rect width="1" height="1" filter="url(#f)"/>'),
      `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaa">]>${svgText("<text>&a;</text>")}`,
      `<?xml-stylesheet href="https://evil.example/x.css"?>${svgText("")}`,
      `<svg xmlns="http://www.w3.org/1999/xhtml"><rect width="1" height="1"/></svg>`,
    ];
    for (const body of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      expect(await reason(run(storage, "logo", key)), body.slice(0, 200)).toBe("invalid_type");
      expect(storage.objects.size, body.slice(0, 200)).toBe(0);
    }
  });

  it("[EXP-010] use bombs (nested, self-referencing or dangling use) are refused", async () => {
    let fanOut = '<defs><rect id="a0" width="1" height="1"/>';
    for (let i = 1; i <= 10; i++) {
      fanOut += `<g id="a${i}">${`<use href="#a${i - 1}"/>`.repeat(10)}</g>`;
    }
    fanOut += '</defs><use href="#a10"/>';
    const cases = [
      svgText(fanOut),
      svgText('<g id="x"><use href="#x"/></g>'),
      svgText('<use href="#missing"/>'),
      svgText(`${'<rect id="r" width="1" height="1"/>'}${'<use href="#r"/>'.repeat(300)}`),
    ];
    for (const body of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      expect(await reason(run(storage, "logo", key)), body.slice(0, 120)).toBe("invalid_type");
      expect(storage.objects.size).toBe(0);
    }
  });

  /** The reviewer's mask fan-out: a mask of `m` rects, a group of `n` masked rects, `u` uses of the group. */
  const maskFanOut = (m: number, n: number, u: number) =>
    svgText(
      `<defs><mask id="m">${'<rect width="2" height="2" fill="white"/>'.repeat(m)}</mask>` +
        `<g id="g">${'<rect width="4" height="4" mask="url(#m)"/>'.repeat(n)}</g></defs>` +
        '<use href="#g"/>'.repeat(u),
    );

  it("[EXP-010] mask and clip-path fan-out bombs are refused in under a second", async () => {
    let chain = "<defs>";
    for (let i = 0; i < 30; i++) {
      const inner = i === 0 ? "" : ` mask="url(#c${i - 1})"`;
      chain += `<mask id="c${i}">${`<rect width="2" height="2"${inner}/>`.repeat(130)}</mask>`;
    }
    chain += '</defs><rect width="4" height="4" mask="url(#c29)"/>';
    const clipFanOut = svgText(
      `<defs><clipPath id="k">${'<rect width="2" height="2"/>'.repeat(400)}</clipPath>` +
        `<g id="g">${'<rect width="4" height="4" style="clip-path:url(#k)"/>'.repeat(400)}</g></defs>` +
        '<use href="#g"/>'.repeat(10),
    );
    const cases: [string, string][] = [
      ["200/200/10", maskFanOut(200, 200, 10)],
      ["400/400/100", maskFanOut(400, 400, 100)],
      ["2000/2800/99", maskFanOut(2000, 2800, 99)],
      ["nested mask chain 30 deep", svgText(chain)],
      ["clip-path fan-out via style", clipFanOut],
    ];
    for (const [label, body] of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      const started = performance.now();
      expect(await reason(run(storage, "logo", key)), label).toBe("invalid_type");
      expect(performance.now() - started, label).toBeLessThan(1000);
      expect(storage.objects.size, label).toBe(0);
    }
  });

  it("[EXP-010] masks or clip paths inside mask or clip path content, and too many masked instances, are refused", () => {
    expect(
      sanitizeSvg(
        svgText(
          '<defs><clipPath id="a"><rect width="1" height="1"/></clipPath>' +
            '<mask id="b"><rect width="1" height="1" clip-path="url(#a)"/></mask></defs><rect width="2" height="2" mask="url(#b)"/>',
        ),
      ).ok,
    ).toBe(false);
    expect(
      sanitizeSvg(
        svgText(
          '<defs><mask id="a"><rect width="1" height="1"/></mask>' +
            '<clipPath id="b"><rect width="1" height="1" style="mask:url(#a)"/></clipPath></defs><rect width="2" height="2" clip-path="url(#b)"/>',
        ),
      ).ok,
    ).toBe(false);
    // 64 masked instances pass, 65 do not (instances count after use expansion).
    const masked = (n: number, uses: number) =>
      svgText(
        `<defs><mask id="m"><rect width="2" height="2" fill="white"/></mask>` +
          `<g id="g">${'<rect width="4" height="4" mask="url(#m)"/>'.repeat(n)}</g></defs>` +
          '<use href="#g"/>'.repeat(uses),
      );
    // The group itself (in defs) counts once, each use once more.
    expect(sanitizeSvg(masked(16, 3)).ok).toBe(true);
    expect(sanitizeSvg(masked(13, 4)).ok).toBe(false);
    // A self-referencing mask is a cycle.
    expect(
      sanitizeSvg(svgText('<defs><mask id="m"><rect width="1" height="1" fill="url(#m)"/></mask></defs><rect width="2" height="2" mask="url(#m)"/>')).ok,
    ).toBe(false);
    // Dash patterns can multiply drawing work without bound; they are refused.
    expect(sanitizeSvg(svgText('<line x1="0" y1="0" x2="1000000" y2="0" stroke="#000" stroke-dasharray="0.001"/>')).ok).toBe(false);
  });

  it("[EXP-010] the expanded instantiation cost (use, mask, clip-path, gradients, path data) is capped", () => {
    // 60 uses of a 200-element group: few elements in the file, 12,000 instantiated.
    const fan = svgText(`<defs><g id="g">${'<rect width="1" height="1"/>'.repeat(200)}</g></defs>${'<use href="#g"/>'.repeat(60)}`);
    expect(sanitizeSvg(fan).ok).toBe(false);
    const small = svgText(`<defs><g id="g">${'<rect width="1" height="1"/>'.repeat(50)}</g></defs>${'<use href="#g"/>'.repeat(20)}`);
    expect(sanitizeSvg(small).ok).toBe(true);
    // Long path data counts by length, so one huge path used many times is refused too.
    const d = `M0 0${" L1 1 L2 0".repeat(4_000)}`;
    expect(sanitizeSvg(svgText(`<defs><path id="p" d="${d}"/></defs>${'<use href="#p"/>'.repeat(20)}`)).ok).toBe(false);
  });

  it("[EXP-010] a Figma logo with a mask and clip paths still rasterises", async () => {
    const storage = createFakeStorage();
    const figma = `<svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
<mask id="mask0_1_2" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
<circle cx="24" cy="24" r="24" fill="#D9D9D9"/>
</mask>
<g mask="url(#mask0_1_2)">
<g clip-path="url(#clip0_1_2)">
<rect width="48" height="48" fill="url(#paint0_linear_1_2)"/>
<path d="M12 30L24 12L36 30H12Z" fill="white"/>
</g>
</g>
<defs>
<linearGradient id="paint0_linear_1_2" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
<stop stop-color="#6E56CF"/>
<stop offset="1" stop-color="#E54666"/>
</linearGradient>
<clipPath id="clip0_1_2">
<rect width="48" height="48" fill="white"/>
</clipPath>
</defs>
</svg>
`;
    const key = await put(storage, "svg", figma);
    const result = await run(storage, "logo", key);
    expect(result.variants).toHaveLength(2);
  });

  it("[EXP-010] too many elements or too deep nesting is refused", async () => {
    const cases = [
      svgText('<rect width="1" height="1"/>'.repeat(20_000)),
      svgText(`${"<g>".repeat(100)}<rect width="1" height="1"/>${"</g>".repeat(100)}`),
    ];
    for (const body of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      expect(await reason(run(storage, "logo", key))).toBe("invalid_type");
      expect(storage.objects.size).toBe(0);
    }
  });

  it("[EXP-010] the rasterised SVG is a re-serialised allowlisted tree, not the uploaded bytes", () => {
    const result = sanitizeSvg(
      '<?xml version="1.0"?><!-- secret comment --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x">' +
        svgText('<title>A &amp; B</title><rect width="10" height="10" fill="#fff"/>'),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).not.toContain("secret comment");
    expect(result.svg).not.toContain("DOCTYPE");
    expect(result.svg).toContain('<rect width="10" height="10" fill="#fff"/>');
    expect(result.svg).toContain("<title>A &amp; B</title>");
    expect(result.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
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

  it("[EXP-010] an SVG that cannot be parsed, is over 1 MB or declares a huge canvas is refused and deleted", async () => {
    const cases: [string, Uint8Array | string, string, string][] = [
      ["malformed", '<svg xmlns="http://www.w3.org/2000/svg"><rect', "invalid_type", EXPERIENCE_SVG_MESSAGES.invalid],
      [
        "not utf-8",
        new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0xff, 0xfe, 0x3e]),
        "invalid_type",
        EXPERIENCE_SVG_MESSAGES.invalid,
      ],
      ["not svg", "<html><body>hi</body></html>", "invalid_type", EXPERIENCE_SVG_MESSAGES.invalid],
      ["oversize", svgText(`<!-- ${"x".repeat(1024 * 1024)} -->`), "too_large", EXPERIENCE_SVG_MESSAGES.tooLarge],
      [
        "huge canvas",
        svgText('<rect width="1" height="1"/>', 'width="100000" height="100000"'),
        "too_large",
        EXPERIENCE_SVG_MESSAGES.tooLarge,
      ],
    ];
    for (const [label, body, expectedReason, expectedMessage] of cases) {
      const storage = createFakeStorage();
      const key = await put(storage, "svg", body);
      const error = await run(storage, "logo", key).catch((e: unknown) => e);
      expect(error, label).toBeInstanceOf(InvalidMediaError);
      expect((error as InvalidMediaError).reason, label).toBe(expectedReason);
      expect((error as InvalidMediaError).message, label).toBe(expectedMessage);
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
