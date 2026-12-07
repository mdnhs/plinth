import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminStackLoading from "./loading";

describe("/admin/stack loading", () => {
  it("[TEC-037] loading renders the AdminSkeletonList rows (no spinner)", () => {
    render(<AdminStackLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading content");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(3);
  });
});
