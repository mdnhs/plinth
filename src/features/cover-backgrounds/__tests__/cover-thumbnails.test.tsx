import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COVER_BACKGROUNDS } from "../catalog";
import { CoverBackgroundCanvas } from "../components/cover-background-canvas";
import { CoverPickerDialog } from "../components/cover-picker-dialog";
import { coverThumbnailSrc } from "../thumbnails";

const PUBLIC_DIR = path.resolve(__dirname, "../../../../public");
const THUMB_DIR = path.join(PUBLIC_DIR, "cover-backgrounds");
const CONFIG = { useBrandColors: true, speed: 40, intensity: 70, pauseOffscreen: true };

describe("cover background thumbnails (Figma Cover BG components, S 133:312)", () => {
  it("[PRO-036] has one WebP file in public/cover-backgrounds for every registry slug, and no extra files", () => {
    const missing = COVER_BACKGROUNDS.filter(
      (item) => !existsSync(path.join(PUBLIC_DIR, coverThumbnailSrc(item.slug))),
    ).map((item) => item.slug);
    expect(missing).toEqual([]);

    const files = readdirSync(THUMB_DIR).sort();
    expect(files).toEqual(COVER_BACKGROUNDS.map((item) => `${item.slug}.webp`).sort());

    const total = files.reduce((sum, file) => sum + statSync(path.join(THUMB_DIR, file)).size, 0);
    expect(total).toBeLessThan(1.5 * 1024 * 1024);
  });

  it("[PRO-036] picker tiles render the matching static thumbnail, lazily, and mount no live canvas", () => {
    const { container } = render(
      <CoverPickerDialog
        open
        onOpenChange={vi.fn()}
        activeSlug="PatternWaves"
        activeConfig={CONFIG}
        accent="green"
        onApply={vi.fn()}
      />,
    );

    for (const item of COVER_BACKGROUNDS) {
      const tile = screen.getByRole("button", { name: item.name });
      const img = within(tile).getByTestId(`cover-thumbnail-${item.slug}`);
      expect(img.getAttribute("src")).toBe(coverThumbnailSrc(item.slug));
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.getAttribute("width")).toBe("320");
      expect(img.getAttribute("height")).toBe("180");
    }

    // Only the details panel preview (and nothing in the 64 tiles) is a live cover.
    const grid = container.ownerDocument.querySelector('[data-slot="cover-picker-grid"]');
    expect(grid?.querySelectorAll('[data-slot="cover-background-canvas"]').length).toBe(0);
  });

  it("[PRO-036] the live cover shows the Figma poster while it is static (reduced motion)", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((q: string) => ({
        matches: q.includes("prefers-reduced-motion"),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    const { container } = render(
      <CoverBackgroundCanvas slug="Aurora" config={CONFIG} accent="green" />,
    );
    const poster = container.querySelector('[data-slot="cover-thumbnail"]');
    expect(poster?.getAttribute("src")).toBe(coverThumbnailSrc("Aurora"));
  });
});
