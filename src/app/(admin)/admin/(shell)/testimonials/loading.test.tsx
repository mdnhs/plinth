import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminTestimonialsLoading from "./loading";

describe("/admin/testimonials loading", () => {
  it("[TST-032] loading renders the AdminSkeletonList rows (no spinner)", () => {
    render(<AdminTestimonialsLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading content");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(3);
  });
});
