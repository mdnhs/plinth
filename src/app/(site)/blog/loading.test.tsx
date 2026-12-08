import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The page imports the feature index (server reads included); only the presentational skeleton is needed here.
vi.mock("@/features/blog", async () => ({
  ...(await vi.importActual<object>("@/features/blog/components/public/blog-skeleton")),
}));
const { default: BlogLoading } = await import("./loading");

describe("public blog loading", () => {
  it("[BLG-067] /blog loading shows six skeleton rows (meta, title, excerpt bars), busy, soft pulse, no spinner", () => {
    render(<BlogLoading />);
    const main = screen.getByRole("main", { name: "Loading posts" });
    expect(main).toHaveAttribute("aria-busy", "true");
    const rows = main.querySelectorAll('[data-slot="blog-skeleton-row"]');
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      for (const bar of ["meta", "title", "excerpt"])
        expect(row.querySelector(`[data-slot="blog-skeleton-${bar}"]`)).not.toBeNull();
      // Pulse only without reduced motion.
      expect(row.className).toContain("motion-safe:animate-pulse");
      expect(row.className).not.toMatch(/(^| )animate-pulse/);
    }
    expect(within(main).queryByRole("progressbar")).toBeNull();
    expect(main.innerHTML).not.toMatch(/animate-spin/);
  });
});
