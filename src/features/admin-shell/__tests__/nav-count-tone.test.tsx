import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminContentList } from "../components/admin-content-list";
import { ADMIN_CONTENT_ROUTES } from "../lib/admin-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("admin nav count tone", () => {
  it("[TEC-076] the mobile Content row shows 'M logos missing' in the destructive colour and 'N tools' muted", () => {
    const { rerender } = render(
      <AdminContentList
        routes={ADMIN_CONTENT_ROUTES}
        counts={{ "/admin/stack": { count: 14, summary: "3 logos missing", tone: "error" } }}
      />,
    );
    const row = screen.getByRole("link", { name: /Tech stack/ });
    const line = within(row).getByText("3 logos missing");
    expect(line.className).toContain("text-destructive");
    expect(line.className).not.toContain("text-muted-foreground");
    expect(row.querySelector('[data-slot="content-count"]')?.textContent).toBe("14");
    rerender(
      <AdminContentList
        routes={ADMIN_CONTENT_ROUTES}
        counts={{ "/admin/stack": { count: 14, summary: "14 tools" } }}
      />,
    );
    const plain = within(screen.getByRole("link", { name: /Tech stack/ })).getByText("14 tools");
    expect(plain.className).toContain("text-muted-foreground");
    expect(plain.className).not.toContain("text-destructive");
  });
});
