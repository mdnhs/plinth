import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminExperienceLoading from "./loading";

describe("/admin/experience loading", () => {
  it("[EXP-033] loading uses the AdminSkeletonList (no spinner)", () => {
    render(<AdminExperienceLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading content");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(3);
  });
});
