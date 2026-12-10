import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminPagesLoading from "./loading";
import AdminPageEditorLoading from "./[key]/loading";

describe("/admin/pages loading", () => {
  it("[PGS-037] the list and the editor load with the AdminSkeletonList rows (no spinner)", () => {
    for (const Loading of [AdminPagesLoading, AdminPageEditorLoading]) {
      const { unmount } = render(<Loading />);
      const status = screen.getByRole("status");
      expect(status).toHaveAttribute("aria-busy", "true");
      expect(status).toHaveTextContent("Loading content");
      expect(status.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(4);
      unmount();
    }
  });
});
