import { act, fireEvent, render, screen, within } from "@testing-library/react";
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

  it('[PRO-047] shortens the brand name like Figma\'s "Alex R."', () => {
    expect(navbarShortName("Alex Rivera")).toBe("Alex R.");
    expect(navbarShortName("  Mononym ")).toBe("Mononym");
    expect(navbarShortName("Ana Maria Costa")).toBe("Ana M.");
  });

  it("[PRO-048] the static top row shows the brand, Resume (the PDF in a new tab) and Contact Me while the bar is hidden", () => {
    const { container } = render(
      <HomeNavbar
        sections={[]}
        profile={{ name: "Test O." }}
        resumeHref="https://media.example/resume.pdf"
        contactHref="#contact"
      />,
    );
    const row = within(container.querySelector('[data-slot="home-top-bar"]') as HTMLElement);
    expect(container.querySelector('[data-slot="home-top-bar"]')?.tagName).toBe("HEADER");
    expect(container.querySelector('[data-slot="home-top-bar"]')).not.toHaveAttribute("inert");
    expect(row.getByText("Test O.")).toBeInTheDocument();
    expect(row.getByRole("link", { name: "Resume" })).toHaveAttribute(
      "href",
      "https://media.example/resume.pdf",
    );
    expect(row.getByRole("link", { name: "Resume" })).toHaveAttribute("target", "_blank");
    expect(row.getByRole("link", { name: "Contact Me" })).toHaveAttribute("href", "#contact");
    // The initials stand in for a missing photo.
    expect(container.querySelector('[data-slot="home-top-bar-avatar"]')).toHaveTextContent("TO");
  });

  it("[PRO-048] without a resume the Resume button is disabled, as in the hero", () => {
    const { container } = render(<HomeNavbar sections={[]} profile={{ name: "Test O." }} />);
    const row = within(container.querySelector('[data-slot="home-top-bar"]') as HTMLElement);
    expect(row.queryByRole("link", { name: "Resume" })).toBeNull();
    expect(row.getByRole("button", { name: "Resume" })).toBeDisabled();
  });

  it("[PRO-048] the row's menu button (390, Figma 2025:2077) opens the menu sheet", async () => {
    const { container } = render(<HomeNavbar sections={[]} profile={{ name: "Test O." }} />);
    const row = within(container.querySelector('[data-slot="home-top-bar"]') as HTMLElement);
    fireEvent.click(row.getByRole("button", { name: "Open menu" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("[MSG-043] without a contact href there is no Contact Me, no mail button and no Let’s Talk menu row; with one each links to it", async () => {
    const none = render(<HomeNavbar sections={[]} profile={{ name: "Test O." }} />);
    expect(none.queryByRole("link", { name: "Contact Me" })).toBeNull();
    expect(none.container.querySelector('[data-slot="mobile-navbar-contact"]')).toBeNull();
    expect(none.container.querySelector('a[href="#contact"]')).toBeNull();
    fireEvent.click(none.getAllByRole("button", { name: "Open menu" })[0]!);
    const emptySheet = await screen.findByRole("dialog");
    expect(within(emptySheet).queryByRole("link", { name: "Let’s Talk" })).toBeNull();
    none.unmount();

    const withContact = render(
      <HomeNavbar sections={[]} profile={{ name: "Test O." }} contactHref="#contact" />,
    );
    const row = within(withContact.container.querySelector('[data-slot="home-top-bar"]') as HTMLElement);
    expect(row.getByRole("link", { name: "Contact Me" })).toHaveAttribute("href", "#contact");
    expect(
      withContact.container.querySelector('[data-slot="mobile-navbar-contact"]'),
    ).toHaveAttribute("href", "#contact");
    fireEvent.click(row.getByRole("button", { name: "Open menu" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("link", { name: "Let’s Talk" })).toHaveAttribute("href", "#contact");
  });
});
