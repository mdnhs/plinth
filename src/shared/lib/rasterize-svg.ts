// client: needs the browser image decoder, a canvas and blob URLs; the server never parses SVG (OD-94, EXP-010)
"use client";

/**
 * Rasterises an SVG logo to a PNG in the admin browser (EXP-010, OD-94), so the upload is an ordinary raster image
 * and the server's raster pipeline (magic bytes, size and pixel limits, WebP variants) handles it.
 *
 * The SVG is only ever loaded through an `<img>` from a blob URL: browsers render image documents without running
 * scripts or event handlers and without fetching external resources. The markup is never put into the page DOM.
 * The only change made to it is on the root `<svg>` start tag (explicit `width`/`height`, and a `viewBox` when it
 * has none), so the drawing renders at the target size with its own aspect ratio.
 */

export const RASTERIZE_SVG_DEFAULTS = {
  /** Longest side of the PNG, in pixels. */
  size: 1024,
  /** Largest SVG accepted (1 MB). */
  maxBytes: 1024 * 1024,
  /** Largest PNG produced: the raster logo limit of the media pipeline (5 MB). */
  maxOutputBytes: 5 * 1024 * 1024,
  /** Longest wait for the browser to load and decode the SVG. */
  timeoutMs: 10_000,
} as const;

/** Largest side the caller may ask for. */
const MAX_SIZE = 4096;

export type RasterizeSvgOptions = {
  size?: number;
  maxBytes?: number;
  maxOutputBytes?: number;
  timeoutMs?: number;
};

export type RasterizeSvgErrorCode =
  "too_large" | "not_an_image" | "zero_size" | "tainted_canvas" | "timeout" | "encode_failed";

export class RasterizeSvgError extends Error {
  constructor(
    public readonly code: RasterizeSvgErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "RasterizeSvgError";
  }
}

const MESSAGES = {
  notAnImage: "This file is not an SVG image. Upload an SVG, PNG, JPG or WebP logo.",
  zeroSize: "This SVG has no size. Give it a width and height or a viewBox, or upload a PNG.",
  tainted: "This SVG can't be converted in the browser. Upload a PNG instead.",
  timeout: "This SVG took too long to load. Upload a PNG instead.",
  encodeFailed: "This SVG could not be converted. Upload a PNG instead.",
} as const;

const mb = (bytes: number) => `${Math.round((bytes / 1024 / 1024) * 10) / 10} MB`;

/** CSS absolute units in px; relative units (%, em, ex) give no intrinsic size. */
const UNIT_PX: Record<string, number> = {
  "": 1,
  px: 1,
  pt: 4 / 3,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
};

/** A root `width`/`height` value in px, or null when it is missing, relative or invalid. */
export function parseSvgLength(value: string | undefined): number | null {
  if (value === undefined) return null;
  const match = /^\s*\+?(\d*\.?\d+(?:e[+-]?\d+)?)\s*(px|pt|pc|mm|cm|in)?\s*$/i.exec(value);
  if (!match) return null;
  const px = Number(match[1]) * (UNIT_PX[(match[2] ?? "").toLowerCase()] ?? Number.NaN);
  return Number.isFinite(px) ? px : null;
}

type ViewBox = { minX: number; minY: number; width: number; height: number };

function parseViewBox(value: string | undefined): ViewBox | null {
  if (value === undefined) return null;
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minX, minY, width, height] = parts as [number, number, number, number];
  return { minX, minY, width, height };
}

const ATTRIBUTE = /(^|\s)([A-Za-z_:][-\w.:]*)\s*=\s*("[^"]*"|'[^']*')/g;
const ROOT_TAG = /^<svg(?=[\s/>])((?:\s+[A-Za-z_:][-\w.:]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/;

export type SvgRoot = {
  /** Index and length of the root start tag in the text. */
  index: number;
  length: number;
  attributes: Record<string, string>;
  selfClosing: boolean;
};

/** How far into the file the prolog and the root start tag must fit. */
const ROOT_WINDOW = 64 * 1024;

/** Finds the root `<svg>` start tag after the prolog (XML declaration, comments, doctype), or null. */
export function findSvgRoot(text: string): SvgRoot | null {
  // Only a prolog may come before the root element. Both patterns are anchored and see a bounded window.
  const prolog =
    /^﻿?\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>)\s*)*/i;
  const start = prolog.exec(text.slice(0, ROOT_WINDOW))?.[0].length ?? 0;
  const match = ROOT_TAG.exec(text.slice(start, start + ROOT_WINDOW));
  if (!match) return null;
  const attributes: Record<string, string> = {};
  for (const [, , name, quoted] of (match[1] ?? "").matchAll(ATTRIBUTE)) {
    if (name && quoted) attributes[name] = quoted.slice(1, -1);
  }
  return { index: start, length: match[0].length, attributes, selfClosing: match[2] === "/" };
}

export type SvgIntrinsicSize = { width: number; height: number; viewBox: string };

/**
 * The drawing's size from its root `width`/`height` (absolute units) or, failing that, its `viewBox`; `zero` when
 * a dimension is zero or negative or there is no size at all.
 */
export function svgIntrinsicSize(attributes: Record<string, string>): SvgIntrinsicSize | "zero" {
  const width = parseSvgLength(attributes.width);
  const height = parseSvgLength(attributes.height);
  const viewBox = parseViewBox(attributes.viewBox);
  if (width === 0 || height === 0) return "zero";
  if (viewBox && (viewBox.width <= 0 || viewBox.height <= 0)) return "zero";
  const box = viewBox
    ? `${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`
    : width && height
      ? `0 0 ${width} ${height}`
      : null;
  if (width && height && box) return { width, height, viewBox: box };
  if (viewBox && box) return { width: viewBox.width, height: viewBox.height, viewBox: box };
  return "zero";
}

/** The PNG size: the longest side is `size`, the aspect ratio is kept, each side at least 1 px. */
export function fitSvgSize(
  width: number,
  height: number,
  size: number,
): { width: number; height: number } {
  const scale = size / Math.max(width, height);
  return {
    width: Math.max(1, Math.min(size, Math.round(width * scale))),
    height: Math.max(1, Math.min(size, Math.round(height * scale))),
  };
}

/** The SVG text with its root tag sized to `width` x `height` over `viewBox`; everything else is untouched. */
export function withRootSize(
  text: string,
  root: SvgRoot,
  width: number,
  height: number,
  viewBox: string,
): string {
  const kept = Object.entries(root.attributes)
    .filter(([name]) => name !== "width" && name !== "height" && name !== "viewBox")
    .map(([name, value]) => ` ${name}="${value.replace(/"/g, "&quot;")}"`)
    .join("");
  const tag = `<svg width="${width}" height="${height}" viewBox="${viewBox}"${kept}${root.selfClosing ? "/" : ""}>`;
  return text.slice(0, root.index) + tag + text.slice(root.index + root.length);
}

function isSvgFile(file: File): boolean {
  if (file.type === "image/svg+xml") return true;
  return file.type === "" && /\.svg$/i.test(file.name);
}

function pngName(name: string): string {
  const base = name.replace(/\.svg$/i, "").trim();
  return `${base || "logo"}.png`;
}

function loadImage(url: string, timeoutMs: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      img.src = "";
      reject(new RasterizeSvgError("timeout", MESSAGES.timeout));
    }, timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new RasterizeSvgError("not_an_image", MESSAGES.notAnImage));
    };
    img.decoding = "async";
    img.src = url;
  });
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(resolve, "image/png");
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Rasterises an SVG `File` to a transparent PNG `File` whose longest side is `size` px (default 1024), keeping the
 * aspect ratio from the root `width`/`height` or `viewBox`. Throws `RasterizeSvgError` (`too_large`,
 * `not_an_image`, `zero_size`, `tainted_canvas`, `timeout`, `encode_failed`).
 */
export async function rasterizeSvgToPng(
  file: File,
  options: RasterizeSvgOptions = {},
): Promise<File> {
  const maxBytes = options.maxBytes ?? RASTERIZE_SVG_DEFAULTS.maxBytes;
  const maxOutputBytes = options.maxOutputBytes ?? RASTERIZE_SVG_DEFAULTS.maxOutputBytes;
  const timeoutMs = options.timeoutMs ?? RASTERIZE_SVG_DEFAULTS.timeoutMs;
  const size = Math.max(
    1,
    Math.min(MAX_SIZE, Math.round(options.size ?? RASTERIZE_SVG_DEFAULTS.size)),
  );

  if (!isSvgFile(file) || file.size === 0) {
    throw new RasterizeSvgError("not_an_image", MESSAGES.notAnImage);
  }
  if (file.size > maxBytes) {
    throw new RasterizeSvgError("too_large", `SVG logos must be at most ${mb(maxBytes)}.`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new RasterizeSvgError("not_an_image", MESSAGES.notAnImage);
  }
  const root = findSvgRoot(text);
  if (!root) throw new RasterizeSvgError("not_an_image", MESSAGES.notAnImage);
  const intrinsic = svgIntrinsicSize(root.attributes);
  if (intrinsic === "zero") throw new RasterizeSvgError("zero_size", MESSAGES.zeroSize);
  const target = fitSvgSize(intrinsic.width, intrinsic.height, size);

  const blob = new Blob(
    [withRootSize(text, root, target.width, target.height, intrinsic.viewBox)],
    {
      type: "image/svg+xml",
    },
  );
  const url = URL.createObjectURL(blob);
  const canvas = document.createElement("canvas");
  try {
    const img = await loadImage(url, timeoutMs);
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new RasterizeSvgError("zero_size", MESSAGES.zeroSize);
    }
    canvas.width = target.width;
    canvas.height = target.height;
    const context = canvas.getContext("2d");
    if (!context) throw new RasterizeSvgError("encode_failed", MESSAGES.encodeFailed);
    // A new canvas is fully transparent; nothing is painted behind the drawing.
    context.clearRect(0, 0, target.width, target.height);
    context.drawImage(img, 0, 0, target.width, target.height);
    let png: Blob | null;
    try {
      png = await canvasToPng(canvas);
    } catch (error) {
      if (error instanceof Error && error.name === "SecurityError") {
        throw new RasterizeSvgError("tainted_canvas", MESSAGES.tainted);
      }
      throw new RasterizeSvgError("encode_failed", MESSAGES.encodeFailed);
    }
    if (!png || png.size === 0) throw new RasterizeSvgError("encode_failed", MESSAGES.encodeFailed);
    if (png.size > maxOutputBytes) {
      throw new RasterizeSvgError(
        "too_large",
        `This logo converts to a PNG over ${mb(maxOutputBytes)}. Simplify it or upload a smaller PNG.`,
      );
    }
    return new File([png], pngName(file.name), { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
