import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { StatCard } from "./stat-card";

describe("StatCard", () => {
  it("[DSN-093] shows label, value and hint; accepts a number value", () => {
    render(
      <StatCard label="Unread messages" value={2} hint="Oldest waiting 2 days" icon="inbox" />,
    );
    expect(screen.getByText("Unread messages")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("Oldest waiting 2 days")).toBeTruthy();
  });

  it("[DSN-093] Figma surface: card fill, 1px border, radius xl, padding 20, gap 8, 18px muted icon", () => {
    const { container } = render(<StatCard label="Unread" value="2" hint="h" icon="inbox" />);
    const card = container.firstElementChild as HTMLElement;
    for (const c of [
      "bg-card",
      "border-border",
      "rounded-xl",
      "p-space-5",
      "gap-space-2",
      "border",
    ])
      expect(card.className).toContain(c);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("width")).toBe("18");
    expect(svg.parentElement!.className).toContain("text-muted-foreground");
  });

  it("[DSN-093] the hint and the icon are optional and left out when absent", () => {
    const { container } = render(<StatCard label="Unread" value="2" />);
    expect(container.querySelector("[data-slot=stat-card-hint]")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
  });

  it("[DSN-095] reads label, value, hint in order; the icon is decorative; axe clean", async () => {
    const { container } = render(
      <StatCard label="Unread" value="2" hint="Oldest 2 days" icon="inbox" />,
    );
    expect(container.textContent).toBe("Unread2Oldest 2 days");
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(await axe(container)).toHaveNoViolations();
  });
});
