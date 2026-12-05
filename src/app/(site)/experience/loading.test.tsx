import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The page imports the feature index (server reads included); only its two presentational parts are needed here.
vi.mock("@/features/experience", async () => ({
  ...(await vi.importActual<object>("@/features/experience/components/public/experience-skeleton")),
  ...(await vi.importActual<object>("@/features/experience/components/public/page-row")),
}));
const { default: ExperienceLoading } = await import("./loading");

describe("public experience components", () => {
  it("[EXP-070] /experience loading shows skeleton rows with the timeline line drawn and no spinner", () => {
    render(<ExperienceLoading />);
    const main = screen.getByRole("main", { name: "Loading experience" });
    expect(main).toHaveAttribute("aria-busy", "true");
    const rows = main.querySelectorAll('[data-slot="experience-skeleton-row"]');
    expect(rows).toHaveLength(3);
    // The line joins each row to the next; the card has four bars (56:358: 280x18, 200x12, 620x12, 480x12).
    expect(main.querySelectorAll('[data-slot="experience-skeleton-line"]')).toHaveLength(2);
    for (const row of rows) {
      const card = row.querySelector('[data-slot="experience-skeleton-card"]')!;
      expect([...card.children].map((bar) => bar.className.match(/h-\S+ w-\S+/)?.[0])).toEqual([
        "h-[18px] w-[280px]",
        "h-3 w-[200px]",
        "h-3 w-[620px]",
        "h-3 w-[480px]",
      ]);
    }
    expect(within(main).queryByRole("progressbar")).toBeNull();
    expect(main.innerHTML).not.toMatch(/animate-spin|animate-pulse/);
  });
});
