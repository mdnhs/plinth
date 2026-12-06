import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrgLogo } from "./org-logo";

describe("OrgLogo", () => {
  it("[EXP-061] without a logo the 40px rail tile shows the initials on primary, decorative", () => {
    const { container } = render(
      <OrgLogo name="Kestrel Labs" logoUrl={null} size={40} slot="experience-logo" />,
    );
    const tile = container.querySelector('[data-slot="experience-logo"]');
    expect(tile).toHaveTextContent("KL");
    expect(tile).toHaveAttribute("aria-hidden", "true");
    expect(tile).toHaveClass("size-10", "bg-primary", "rounded-lg", "border");
  });

  it("[EXP-064] with a logo the 56px tile shows the contained logo variant with an empty alt", () => {
    const { container } = render(
      <OrgLogo
        name="Kestrel Labs"
        logoUrl="https://cdn.example.com/uploads/a-w256.webp"
        size={56}
        slot="detail-logo"
      />,
    );
    const tile = container.querySelector('[data-slot="detail-logo"]');
    expect(tile).toHaveClass("size-14", "bg-background");
    const img = tile?.querySelector("img");
    expect(img).toHaveAttribute("alt", "");
    expect(img?.getAttribute("src")).toMatch(/a-w(128|256)\.webp/);
  });
});
