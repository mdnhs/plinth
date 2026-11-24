import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("[DSN-072] shows the icon, title, description and action in Figma order", () => {
    const { container } = render(
      <EmptyState
        icon="inbox"
        title="No messages yet"
        description="When someone fills the form, it lands here."
        action={<button type="button">Copy portfolio link</button>}
      />,
    );
    const root = container.querySelector('[data-slot="empty-state"]')!;
    const order = [...root.children].map((el) => el.getAttribute("data-slot"));
    expect(order).toEqual([
      "empty-state-icon",
      "empty-state-title",
      "empty-state-description",
      "empty-state-action",
    ]);
    expect(root.querySelector('[data-slot="empty-state-icon"] svg')).not.toBeNull();
    expect(screen.getByText("No messages yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy portfolio link" })).toBeTruthy();
  });

  it("[DSN-072] leaves out the description and the action when they are not given", () => {
    const { container } = render(<EmptyState icon="inbox" title="Nothing here" />);
    expect(container.querySelector('[data-slot="empty-state-description"]')).toBeNull();
    expect(container.querySelector('[data-slot="empty-state-action"]')).toBeNull();
  });

  it("[DSN-074] the icon is decorative and the state passes axe", async () => {
    const { container } = render(
      <EmptyState
        icon="inbox"
        title="No messages yet"
        description="When someone fills the form, it lands here."
        action={<button type="button">Copy portfolio link</button>}
      />,
    );
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(await axe(container)).toHaveNoViolations();
  });
});
