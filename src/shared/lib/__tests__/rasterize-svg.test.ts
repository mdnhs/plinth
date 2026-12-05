import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RASTERIZE_SVG_DEFAULTS,
  RasterizeSvgError,
  findSvgRoot,
  fitSvgSize,
  parseSvgLength,
  rasterizeSvgToPng,
  svgIntrinsicSize,
  withRootSize,
} from "../rasterize-svg";

// The browser behaviour (no script, no network, real PNG output) is covered by e2e/design-system/rasterize-svg.spec.ts.
// These tests cover validation, sizing and error mapping with the DOM stubbed.

const svgFile = (text: string, name = "logo.svg", type = "image/svg+xml") =>
  new File([text], name, { type });
const LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40"><rect width="120" height="40"/></svg>';

async function codeOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RasterizeSvgError);
  return (error as RasterizeSvgError).code;
}

type FakeImage = {
  onload: (() => void) | null;
  onerror: (() => void) | null;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
};

/** Stubs Image, document.createElement("canvas") and blob URLs; returns what the code did with them. */
function stubBrowser(
  opts: { load?: "load" | "error" | "never"; toBlob?: (cb: (b: Blob | null) => void) => void } = {},
) {
  const images: FakeImage[] = [];
  class Img implements FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = 0;
    naturalHeight = 0;
    decoding = "auto";
    #src = "";
    constructor() {
      images.push(this);
    }
    get src() {
      return this.#src;
    }
    set src(value: string) {
      this.#src = value;
      if (!value) return;
      if (opts.load === "never") return;
      queueMicrotask(() => {
        if (opts.load === "error") this.onerror?.();
        else {
          this.naturalWidth = 1;
          this.naturalHeight = 1;
          this.onload?.();
        }
      });
    }
  }
  const draws: unknown[][] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      clearRect: () => {},
      drawImage: (...args: unknown[]) => draws.push(args),
    }),
    toBlob:
      opts.toBlob ??
      ((cb: (b: Blob | null) => void) =>
        cb(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }))),
  };
  vi.stubGlobal("Image", Img);
  vi.stubGlobal("document", { createElement: (tag: string) => (tag === "canvas" ? canvas : null) });
  const blobs: Blob[] = [];
  const created = vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return `blob:test/${blobs.length}`;
  });
  const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  return { images, draws, canvas, blobs, created, revoked };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("rasterizeSvgToPng validation (EXP-010)", () => {
  it("[EXP-010] defaults: 1024 px longest side, 1 MB SVG input, 5 MB PNG output", () => {
    expect(RASTERIZE_SVG_DEFAULTS).toMatchObject({
      size: 1024,
      maxBytes: 1024 * 1024,
      maxOutputBytes: 5 * 1024 * 1024,
    });
  });

  it("[EXP-010] refuses an SVG over 1 MB, an empty file and a file that is not SVG before loading anything", async () => {
    const browser = stubBrowser();
    const big = svgFile(LOGO.replace("<rect", `<!-- ${"x".repeat(1024 * 1024)} --><rect`));
    expect(await codeOf(rasterizeSvgToPng(big))).toBe("too_large");
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO), { maxBytes: 10 }))).toBe("too_large");
    expect(await codeOf(rasterizeSvgToPng(svgFile("")))).toBe("not_an_image");
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO, "logo.png", "image/png")))).toBe(
      "not_an_image",
    );
    expect(await codeOf(rasterizeSvgToPng(svgFile("<html><body>hi</body></html>")))).toBe(
      "not_an_image",
    );
    expect(
      await codeOf(
        rasterizeSvgToPng(
          new File([new Uint8Array([0x3c, 0x73, 0xff, 0xfe])], "x.svg", { type: "image/svg+xml" }),
        ),
      ),
    ).toBe("not_an_image");
    expect(browser.created).not.toHaveBeenCalled();
  });

  it("[EXP-010] refuses an SVG with a zero, negative or missing size", async () => {
    stubBrowser();
    for (const attrs of [
      'width="0" height="10"',
      'viewBox="0 0 0 10"',
      'viewBox="0 0 10 -5"',
      "",
      'width="50%" height="50%"',
    ]) {
      const file = svgFile(`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}><rect/></svg>`);
      expect(await codeOf(rasterizeSvgToPng(file)), attrs).toBe("zero_size");
    }
  });

  it("[EXP-010] accepts a .svg file the OS gave no type, and names the PNG after it", async () => {
    stubBrowser();
    const png = await rasterizeSvgToPng(svgFile(LOGO, "Acme Logo.svg", ""));
    expect([png.name, png.type]).toEqual(["Acme Logo.png", "image/png"]);
  });

  it("[EXP-010] sizes the root tag to the target and revokes the blob URL", async () => {
    const browser = stubBrowser();
    await rasterizeSvgToPng(svgFile(LOGO));
    const sent = await browser.blobs[0]!.text();
    expect(browser.blobs[0]!.type).toBe("image/svg+xml");
    expect(
      sent.startsWith(
        '<svg width="1024" height="341" viewBox="0 0 120 40" xmlns="http://www.w3.org/2000/svg">',
      ),
    ).toBe(true);
    expect(browser.draws[0]?.slice(1)).toEqual([0, 0, 1024, 341]);
    expect(browser.revoked).toHaveBeenCalledWith("blob:test/1");
  });

  it("[EXP-010] maps a SecurityError from the canvas to tainted_canvas and still revokes the URL", async () => {
    const browser = stubBrowser({
      toBlob: () => {
        throw Object.assign(new Error("tainted"), { name: "SecurityError" });
      },
    });
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO)))).toBe("tainted_canvas");
    expect(browser.revoked).toHaveBeenCalledTimes(1);
  });

  it("[EXP-010] a PNG over the output limit or an empty encode is refused", async () => {
    stubBrowser({ toBlob: (cb) => cb(new Blob([new Uint8Array(100)])) });
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO), { maxOutputBytes: 50 }))).toBe(
      "too_large",
    );
    vi.restoreAllMocks();
    stubBrowser({ toBlob: (cb) => cb(null) });
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO)))).toBe("encode_failed");
  });

  it("[EXP-010] an SVG the browser cannot decode is not_an_image; one that never loads times out", async () => {
    stubBrowser({ load: "error" });
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO)))).toBe("not_an_image");
    vi.restoreAllMocks();
    const browser = stubBrowser({ load: "never" });
    expect(await codeOf(rasterizeSvgToPng(svgFile(LOGO), { timeoutMs: 20 }))).toBe("timeout");
    // The pending load is abandoned and its URL revoked.
    expect(browser.images[0]!.src).toBe("");
    expect(browser.revoked).toHaveBeenCalledTimes(1);
  });
});

describe("SVG sizing helpers (EXP-010)", () => {
  it("[EXP-010] parses absolute lengths and ignores relative ones", () => {
    expect(parseSvgLength("120")).toBe(120);
    expect(parseSvgLength(" 64px ")).toBe(64);
    expect(parseSvgLength("1in")).toBe(96);
    expect(parseSvgLength("72pt")).toBe(96);
    expect(parseSvgLength("2.54cm")).toBeCloseTo(96);
    for (const relative of ["50%", "2em", "auto", "", "-5", undefined])
      expect(parseSvgLength(relative), String(relative)).toBeNull();
  });

  it("[EXP-010] keeps the aspect ratio from width/height, else from the viewBox (viewBox-only SVGs)", () => {
    expect(svgIntrinsicSize({ width: "120", height: "40", viewBox: "0 0 120 40" })).toEqual({
      width: 120,
      height: 40,
      viewBox: "0 0 120 40",
    });
    expect(svgIntrinsicSize({ viewBox: "0 0 200 100" })).toEqual({
      width: 200,
      height: 100,
      viewBox: "0 0 200 100",
    });
    expect(svgIntrinsicSize({ viewBox: "-10,-10 20,40", width: "100%" })).toEqual({
      width: 20,
      height: 40,
      viewBox: "-10 -10 20 40",
    });
    // No viewBox: one is added so the drawing scales with the new width and height.
    expect(svgIntrinsicSize({ width: "30", height: "10" })).toEqual({
      width: 30,
      height: 10,
      viewBox: "0 0 30 10",
    });
    expect(svgIntrinsicSize({ width: "30" })).toBe("zero");
    expect(fitSvgSize(120, 40, 1024)).toEqual({ width: 1024, height: 341 });
    expect(fitSvgSize(100, 400, 1024)).toEqual({ width: 256, height: 1024 });
    expect(fitSvgSize(100_000, 1, 1024)).toEqual({ width: 1024, height: 1 });
  });

  it("[EXP-010] finds the root tag after an XML declaration, comments and a doctype, and rewrites only that tag", () => {
    const text =
      '<?xml version="1.0"?>\n<!-- made in Illustrator -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd">\n' +
      "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='5' stroke-width=\"2\"><rect width=\"10\" height=\"5\"/></svg>";
    const root = findSvgRoot(text);
    expect(root?.attributes).toEqual({
      xmlns: "http://www.w3.org/2000/svg",
      width: "10",
      height: "5",
      "stroke-width": "2",
    });
    const out = withRootSize(text, root!, 1024, 512, "0 0 10 5");
    expect(out).toContain(
      '<svg width="1024" height="512" viewBox="0 0 10 5" xmlns="http://www.w3.org/2000/svg" stroke-width="2">',
    );
    expect(out).toContain('<rect width="10" height="5"/></svg>');
    expect(out.startsWith('<?xml version="1.0"?>\n<!-- made in Illustrator -->')).toBe(true);
    expect(findSvgRoot("<html><svg></svg></html>")).toBeNull();
    expect(findSvgRoot(`${" ".repeat(70 * 1024)}<svg viewBox="0 0 1 1"/>`)).toBeNull();
  });
});
