import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LogoTile } from "../components/logo-tile";

describe("LogoTile fallback", () => {
  it("[TEC-040] without a logo the fallback replaces the initials inside the same primary tile", () => {
    const { container } = render(
      <LogoTile
        company="Next.js"
        logoUrl={null}
        size={48}
        fallback={<b data-testid="mono">N</b>}
      />,
    );
    const tile = container.querySelector("[data-slot=logo-tile]")!;
    expect(tile.className).toContain("bg-primary");
    expect(tile.querySelector("[data-testid=mono]")).not.toBeNull();
    expect(tile.textContent).toBe("N");
  });

  it("[TEC-040] with a logo the fallback is not rendered", () => {
    const { container } = render(
      <LogoTile company="Next.js" logoUrl="/logo.png" size={48} fallback={<b>N</b>} />,
    );
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("[TEC-040] without a fallback the tile still shows the company initials", () => {
    const { container } = render(<LogoTile company="Acme Corp" logoUrl={null} size={40} />);
    expect(container.querySelector("[data-slot=logo-tile]")!.textContent).toBe("AC");
  });

  it("[TEC-040] an empty fallback falls back to the initials, never an empty tile", () => {
    const { container } = render(
      <LogoTile company="Acme Corp" logoUrl={null} size={40} fallback="" />,
    );
    expect(container.querySelector("[data-slot=logo-tile]")!.textContent).toBe("AC");
  });
});
