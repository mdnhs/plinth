import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./status-badge";

const cases = [
  ["published", "Published", "bg-success-subtle", "bg-success", "text-brand-foreground"],
  ["draft", "Draft", "bg-muted", "bg-muted-foreground", "text-muted-foreground"],
  ["hidden", "Hidden", "bg-muted", "bg-muted-foreground", "text-muted-foreground"],
  ["new", "New", "bg-success-subtle", "bg-success", "text-brand-foreground"],
] as const;

describe("StatusBadge", () => {
  for (const [status, label, bg, dot, text] of cases) {
    it(`[DSN-090] ${status}: label "${label}", pill, ${bg} fill, 6px ${dot} dot, ${text} text`, () => {
      render(<StatusBadge status={status} />);
      const badge = screen.getByText(label).closest("[data-slot=status-badge]") as HTMLElement;
      expect(badge.dataset.status).toBe(status);
      for (const c of ["rounded-full", bg, text, "pl-space-2", "pr-space-2-5", "gap-space-1-5"])
        expect(badge.className).toContain(c);
      const dotEl = badge.querySelector("[data-slot=status-dot]") as HTMLElement;
      expect(dotEl.className).toContain(dot);
      expect(dotEl.className).toContain("size-1.5");
      expect(dotEl.getAttribute("aria-hidden")).toBe("true");
    });
  }

  it("[BLG-031] scheduled: label \"Scheduled\" in the info tone (warning-subtle fill, warning dot and text)", () => {
    render(<StatusBadge status="scheduled" />);
    const badge = screen.getByText("Scheduled").closest("[data-slot=status-badge]") as HTMLElement;
    expect(badge.dataset.status).toBe("scheduled");
    for (const c of [
      "rounded-full",
      "bg-warning-subtle",
      "text-warning-foreground",
      "pl-space-2",
      "pr-space-2-5",
      "gap-space-1-5",
    ])
      expect(badge.className).toContain(c);
    const dotEl = badge.querySelector("[data-slot=status-dot]") as HTMLElement;
    expect(dotEl.className).toContain("bg-warning");
    expect(dotEl.getAttribute("aria-hidden")).toBe("true");
  });

  it("[DSN-092] the status is carried by the visible text, not by colour alone; axe clean", async () => {
    const { container } = render(
      <>
        <StatusBadge status="published" />
        <StatusBadge status="draft" />
        <StatusBadge status="hidden" />
        <StatusBadge status="new" />
      </>,
    );
    expect(container.textContent).toBe("PublishedDraftHiddenNew");
    expect(await axe(container)).toHaveNoViolations();
  });
});
