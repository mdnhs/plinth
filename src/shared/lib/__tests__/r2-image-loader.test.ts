import { describe, expect, it } from "vitest";
import { r2ImageLoader, selectVariantWidth } from "../r2-image-loader";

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
});

