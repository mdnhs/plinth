import { describe, expect, it } from "vitest";
import {
  GALLERY_PHOTO_WIDTHS,
  LOGO_WIDTHS,
  r2ImageLoader,
  r2LoaderFor,
  selectVariantWidth,
} from "../r2-image-loader";

describe("r2ImageLoader", () => {
  it("[PRO-013] picks the smallest pre-built variant width >= requested width", () => {
    expect(selectVariantWidth(48, [128, 256, 512])).toBe(128);
    expect(selectVariantWidth(128, [128, 256, 512])).toBe(128);
    expect(selectVariantWidth(192, [128, 256, 512])).toBe(256);
    expect(selectVariantWidth(1024, [128, 256, 512])).toBe(512);
  });

  it("[PRO-013] maps R2 WebP variant URLs by requested width and passes local assets through", () => {
    const src = "https://cdn.example.com/uploads/2026/avatar-123-w512.webp";
    expect(r2ImageLoader({ src, width: 64 })).toBe(
      "https://cdn.example.com/uploads/2026/avatar-123-w128.webp",
    );
    expect(r2ImageLoader({ src, width: 200 })).toBe(
      "https://cdn.example.com/uploads/2026/avatar-123-w256.webp",
    );
    expect(r2ImageLoader({ src, width: 600 })).toBe(
      "https://cdn.example.com/uploads/2026/avatar-123-w512.webp",
    );
    expect(r2ImageLoader({ src: "/design-system/avatar-owner.png", width: 128 })).toBe(
      "/design-system/avatar-owner.png",
    );
  });

  it("[EXP-065] gallery photos map to their own 480/960/1600 variants, not the avatar widths", () => {
    const src = "https://cdn.example.com/uploads/2026/p-w1600.webp";
    const loader = r2LoaderFor(GALLERY_PHOTO_WIDTHS);
    expect(loader({ src, width: 384 })).toBe("https://cdn.example.com/uploads/2026/p-w480.webp");
    expect(loader({ src, width: 828 })).toBe("https://cdn.example.com/uploads/2026/p-w960.webp");
    expect(loader({ src, width: 3840 })).toBe("https://cdn.example.com/uploads/2026/p-w1600.webp");
    expect(r2LoaderFor(LOGO_WIDTHS)({ src: "https://c.dev/l-w256.webp", width: 96 })).toBe(
      "https://c.dev/l-w128.webp",
    );
  });
});
