import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The page imports the feature index (server reads included); only the presentational skeleton is needed here.
vi.mock("@/features/projects", async () => ({
  ...(await vi.importActual<object>("@/features/projects/components/public/projects-skeleton")),
}));
const { default: ProjectsLoading } = await import("./loading");

describe("public projects loading", () => {
  it("[PRJ-071] /projects loading shows four skeleton cards in the 2-column grid, busy, and no spinner", () => {
    render(<ProjectsLoading />);
    const main = screen.getByRole("main", { name: "Loading projects" });
    expect(main).toHaveAttribute("aria-busy", "true");
    expect(main.querySelectorAll('[data-slot="projects-skeleton-card"]')).toHaveLength(4);
    expect(within(main).queryByRole("progressbar")).toBeNull();
    expect(main.innerHTML).not.toMatch(/animate-spin/);
  });
});
