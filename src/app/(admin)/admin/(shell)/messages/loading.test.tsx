import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminMessagesLoading from "./loading";

describe("/admin/messages loading", () => {
  it("[MSG-058] loading renders the AdminSkeletonList rows (no spinner)", () => {
    render(<AdminMessagesLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading content");
    expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(4);
  });
});
