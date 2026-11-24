import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackToTop } from "./index";

const scrollTo = (y: number, innerHeight = 900) => {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
};

let reduced = false;
beforeEach(() => {
  reduced = false;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: query.includes("prefers-reduced-motion") && reduced,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  scrollTo(0);
});
afterEach(() => vi.unstubAllGlobals());

const root = () => document.querySelector<HTMLElement>('[data-slot="back-to-top"]')!;
const button = () => screen.getByRole("button", { name: "Back to top", hidden: true });

describe("BackToTop", () => {
  it("[DSN-113] is hidden, inert and not focusable before one screen of scroll", () => {
    render(<BackToTop />);
    expect(root().hasAttribute("inert")).toBe(true);
    expect(root().getAttribute("data-state")).toBe("hidden");
    expect(root().className).toMatch(/\binvisible\b/);
    // jsdom has no layout or inert focus rules: the button is inside the inert root (the e2e spec checks
    // that Tab skips it in Chrome).
    expect(button().closest("[inert]")).toBe(root());
    scrollTo(899);
    expect(root().getAttribute("data-state")).toBe("hidden");
  });

  it("[DSN-113] appears after one screen (scrollY >= innerHeight) and hides again above it", () => {
    render(<BackToTop />);
    scrollTo(900);
    expect(root().getAttribute("data-state")).toBe("visible");
    expect(root().hasAttribute("inert")).toBe(false);
    expect(root().className).not.toMatch(/(^|\s)invisible(\s|$)/);
    expect(screen.getByRole("button", { name: "Back to top" })).toBeTruthy();
    scrollTo(100);
    expect(root().getAttribute("data-state")).toBe("hidden");
  });

  it("[DSN-111] click scrolls to the top smoothly", async () => {
    const user = userEvent.setup();
    render(<BackToTop />);
    scrollTo(2000);
    await user.click(button());
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("[DSN-111] with reduced motion the jump is instant", async () => {
    reduced = true;
    const user = userEvent.setup();
    render(<BackToTop />);
    scrollTo(2000);
    await user.click(button());
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("[DSN-113] the tooltip text is decorative (the button has the name); the icon is hidden", () => {
    render(<BackToTop />);
    scrollTo(1200);
    const tip = document.querySelector('[data-slot="back-to-top-tooltip"]')!;
    expect(tip.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(tip.textContent).toBe("Back to top");
    expect(button().querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[DSN-113] passes axe when visible", async () => {
    const { container } = render(<BackToTop />);
    scrollTo(1200);
    expect(await axe(container)).toHaveNoViolations();
  });
});
