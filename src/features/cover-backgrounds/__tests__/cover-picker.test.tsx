import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  COVER_BACKGROUNDS,
  COVER_BG_CATEGORIES,
} from "../catalog";
import { CoverBackgroundCanvas } from "../components/cover-background-canvas";
import { CoverPickerDialog } from "../components/cover-picker-dialog";

describe("cover backgrounds registry and picker", () => {
  it("[PRO-030] [PRO-031] [PRO-032] registers all 64 backgrounds across 6 categories and pauses under reduced motion", () => {
    expect(COVER_BACKGROUNDS).toHaveLength(64);
    const catSum = COVER_BG_CATEGORIES.filter((c) => c.id !== "all").reduce(
      (sum, c) => sum + c.count,
      0,
    );
    expect(catSum).toBe(64);

    // Simulate prefers-reduced-motion: reduce
    const listeners = new Set<() => void>();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((q: string) => ({
        matches: q.includes("prefers-reduced-motion"),
        media: q,
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      })),
    });

    const { container } = render(
      <CoverBackgroundCanvas
        slug="Aurora"
        config={{
          useBrandColors: true,
          speed: 40,
          intensity: 70,
          pauseOffscreen: true,
        }}
        accent="green"
      />,
    );
    const canvasWrap = container.querySelector('[data-slot="cover-background-canvas"]');
    expect(canvasWrap?.getAttribute("data-cover-animating")).toBe("false");
  });

  it("[PRO-033] [PRO-034] [PRO-035] filters by search/category, updates sliders, and applies selected background", () => {
    const onApply = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <CoverPickerDialog
        open={true}
        onOpenChange={onOpenChange}
        activeSlug="PatternWaves"
        activeConfig={{
          useBrandColors: true,
          speed: 40,
          intensity: 70,
          pauseOffscreen: true,
        }}
        accent="green"
        onApply={onApply}
      />,
    );

    expect(screen.getByText("Showing 64 of 64 backgrounds")).toBeInTheDocument();

    // Filter by category tab "Light & rays"
    fireEvent.click(screen.getByRole("tab", { name: /Light & rays/i }));
    expect(screen.getByText("Showing 16 of 64 backgrounds")).toBeInTheDocument();

    // Select Aurora & customize speed slider
    fireEvent.click(screen.getByRole("button", { name: /^Aurora\b/i }));
    const speedSlider = screen.getByLabelText("Speed");
    fireEvent.change(speedSlider, { target: { value: "75" } });

    fireEvent.click(screen.getByRole("button", { name: "Apply Aurora" }));
    expect(onApply).toHaveBeenCalledWith("Aurora", {
      useBrandColors: true,
      speed: 75,
      intensity: 70,
      pauseOffscreen: true,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
