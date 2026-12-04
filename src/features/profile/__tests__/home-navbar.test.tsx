import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeNavbar } from "../components/home-navbar";
import { navbarShortName } from "../components/navbar-profile";

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;
const observers: Array<{ cb: Callback; target?: Element }> = [];

beforeEach(() => {
  observers.length = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      cb: Callback;
      constructor(cb: Callback) {
        this.cb = cb;
        observers.push({ cb });
      }
      observe(target: Element) {
        observers[observers.length - 1]!.target ??= target;
        const own = observers.find((o) => o.cb === this.cb);
        if (own) own.target = target;
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("HomeNavbar", () => {
  it("[PRO-047] stays hidden and inert while the hero is in view, then appears once it has scrolled away", () => {
    const hero = document.createElement("section");
    hero.id = "hero";
    document.body.append(hero);
    const { container } = render(<HomeNavbar sections={[]} profile={{ name: "Test O." }} />);
    const bar = container.querySelector('[data-slot="home-navbar"]')!;
    expect(bar).toHaveAttribute("data-revealed", "false");
    expect(bar).toHaveAttribute("inert");
    expect(bar).toHaveAttribute("aria-hidden", "true");

    const heroObserver = observers.find((o) => o.target === hero)!;
    act(() => heroObserver.cb([{ isIntersecting: false }]));
    expect(bar).toHaveAttribute("data-revealed", "true");
    expect(bar).not.toHaveAttribute("inert");
    expect(bar).not.toHaveAttribute("aria-hidden");
    // Desktop StickyNavbar from 768, MobileNavbar below it, both with the owner's brand.
    expect(container.querySelector('[data-slot="sticky-navbar"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="mobile-navbar"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-slot="navbar-name"]')[0]).toHaveTextContent("Test O.");

    act(() => heroObserver.cb([{ isIntersecting: true }]));
    expect(bar).toHaveAttribute("data-revealed", "false");
    hero.remove();
  });

  it("[PRO-047] lists no section links when the page has only the hero", () => {
    const { container } = render(<HomeNavbar sections={[]} profile={{ name: "Test O." }} />);
    expect(container.querySelectorAll('[data-slot="sticky-navbar-links"] a')).toHaveLength(0);
  });

  it("[PRO-047] shortens the brand name like Figma's \"Alex R.\"", () => {
    expect(navbarShortName("Alex Rivera")).toBe("Alex R.");
    expect(navbarShortName("  Mononym ")).toBe("Mononym");
    expect(navbarShortName("Ana Maria Costa")).toBe("Ana C.");
  });
});
