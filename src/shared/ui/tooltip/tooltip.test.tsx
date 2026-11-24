import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./index";

function CopyEmail({ delay = 0 }: { delay?: number }) {
  return (
    <main>
      <TooltipProvider delayDuration={delay}>
        <Tooltip>
          <TooltipTrigger aria-label="Copy">⧉</TooltipTrigger>
          <TooltipContent>Copy email</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <button type="button">Elsewhere</button>
    </main>
  );
}

const trigger = () => screen.getByRole("button", { name: "Copy" });

describe("Tooltip", () => {
  it("[DSN-086] opens on keyboard focus and describes the trigger", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.tab();
    expect(document.activeElement).toBe(trigger());
    const tip = await screen.findByRole("tooltip");
    expect(tip.textContent).toBe("Copy email");
    expect(trigger()).toHaveAccessibleDescription("Copy email");
  });

  it("[DSN-086] opens on hover (closing on pointer leave needs real geometry: e2e)", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.hover(trigger());
    expect(await screen.findByRole("tooltip")).toBeTruthy();
  });

  it("[DSN-086] Escape closes it and keeps focus on the trigger", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.tab();
    await screen.findByRole("tooltip");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    expect(document.activeElement).toBe(trigger());
    expect(trigger()).not.toHaveAttribute("aria-describedby");
  });

  it("[DSN-086] closes when focus moves on", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.tab();
    await screen.findByRole("tooltip");
    await user.tab();
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("[DSN-084] the bubble holds the text and the Figma arrow (10x5 box, triangle 8.66 wide)", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.tab();
    await screen.findByRole("tooltip");
    const bubble = document.querySelector('[data-slot="tooltip-content"]')!;
    expect(bubble.className).toMatch(/\bbg-primary\b/);
    expect(bubble.className).toMatch(/\btext-primary-foreground\b/);
    const arrow = bubble.querySelector('[data-slot="tooltip-arrow"]')!;
    expect(arrow.getAttribute("viewBox")).toBe("0 0 10 5");
    expect(arrow.getAttribute("width")).toBe("10");
    expect(arrow.getAttribute("height")).toBe("5");
  });

  it("[DSN-086] the open tooltip passes axe", async () => {
    const user = userEvent.setup();
    render(<CopyEmail />);
    await user.tab();
    await screen.findByRole("tooltip");
    // The portalled bubble sits outside <main>; "region" is a page-level rule (checked on the gallery in e2e).
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});
