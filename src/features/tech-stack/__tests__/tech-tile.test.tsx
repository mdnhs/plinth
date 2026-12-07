import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TechTile } from "../components/admin/tech-tile";
import type { AdminTechnology } from "../schemas/tech-stack";

const base: AdminTechnology = {
  id: "00000000-0000-4000-8000-000000000101",
  groupId: "00000000-0000-4000-8000-000000000001",
  name: "Next.js",
  monogram: "",
  logoKey: null,
  logo: null,
  visible: true,
  position: 0,
  version: 1,
  updatedAt: "2026-12-07T00:00:00.000Z",
};

const renderTile = (technology: AdminTechnology) =>
  render(
    <ul>
      <TechTile
        technology={technology}
        onOpen={vi.fn()}
        moving={false}
        tileRef={() => {}}
        onReorderPointerDown={vi.fn()}
        onReorderKeyDown={vi.fn()}
      />
    </ul>,
  );

describe("TechTile", () => {
  it("[TEC-032] a hidden technology dims its content to 50% and says 'Hidden' under the name", () => {
    renderTile({ ...base, visible: false, logoKey: "x-w256.webp" });
    const tile = screen.getByRole("button", { name: "Edit Next.js, hidden" });
    expect(tile).toHaveAttribute("data-hidden", "true");
    expect(tile.querySelector('[data-slot="tech-tile-content"]')!.className).toContain(
      "opacity-50",
    );
    expect(tile.querySelector('[data-slot="tech-tile-hidden"]')).toHaveTextContent("Hidden");
  });

  it("[TEC-032] a hidden technology without a logo keeps the missing look", () => {
    renderTile({ ...base, visible: false });
    const tile = screen.getByRole("button", { name: "Edit Next.js, no logo, hidden" });
    expect(tile).toHaveAttribute("data-missing", "true");
    expect(tile).toHaveTextContent("Upload logo");
    expect(tile).toHaveTextContent("Hidden");
  });

  it("[TEC-031] a visible technology without a logo shows the missing state and no 'Hidden'", () => {
    renderTile(base);
    const tile = screen.getByRole("button", { name: "Edit Next.js, no logo" });
    expect(tile).toHaveTextContent("Upload logo");
    expect(tile.querySelector('[data-slot="tech-tile-hidden"]')).toBeNull();
  });
});
