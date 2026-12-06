import { render } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import { DetailGallery } from "./detail-gallery";

const photos = [1, 2, 3].map((n) => ({
  url: `https://media.example.test/uploads/2026/p${n}-w1600.webp`,
  width: 1600,
  height: 1067,
  caption: `Caption ${n}`,
}));

describe("DetailGallery", () => {
  it("[PRJ-066] the cover tile and the first carousel slide use the same empty alt when the name starts with the chip", () => {
    const { container } = render(
      <NuqsTestingAdapter>
        <DetailGallery
          photos={photos}
          label="Skyvoya"
          chip="2025 · SKYVOYA"
          meta="2025 · Skyvoya"
        />
      </NuqsTestingAdapter>,
    );
    const altOf = (slot: string, n: number) =>
      container
        .querySelectorAll(`[data-slot="${slot}"]`)
        [n]!.querySelector("img")!
        .getAttribute("alt");
    expect(altOf("detail-gallery-tile", 0)).toBe("");
    expect(altOf("detail-gallery-slide", 0)).toBe("");
    // Other photos keep their caption as alt, in the grid and the carousel alike.
    expect(altOf("detail-gallery-tile", 1)).toBe("Caption 2");
    expect(altOf("detail-gallery-slide", 1)).toBe("Caption 2");
  });
});
