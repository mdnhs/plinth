import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminProjectsLoading from "./loading";

describe("/admin/projects loading", () => {
  it("[PRJ-036] loading uses the AdminSkeletonList (no spinner)", () => {
    render(<AdminProjectsLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(3);
  });
});
