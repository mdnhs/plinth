import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminEducationLoading from "./loading";

describe("/admin/education loading", () => {
  it("[EDU-032] loading renders the AdminSkeletonList rows (no spinner)", () => {
    render(<AdminEducationLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading content");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(3);
  });
});
