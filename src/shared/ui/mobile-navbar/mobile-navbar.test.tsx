import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { MobileNavbar } from "./index";

const sections = [
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "github", label: "GitHub" },
];
const profile = {
  name: "Alex R.",
  fullName: "Alex Rivera",
  role: "Software Engineer · Lisbon",
  avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" },
};
const contact = { href: "#contact", label: "Contact", menuLabel: "Let’s Talk" };

function Live({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {sections.map((s) => (
        <section key={s.id} id={s.id} aria-label={s.label} />
      ))}
      <MobileNavbar
        sections={sections}
        open={open}
        onOpenChange={(o) => {
          onOpenChange?.(o);
          setOpen(o);
        }}
        activeId="projects"
        progress={0.32}
        profile={profile}
        contact={contact}
        footer={<p>Footer slot</p>}
      />
    </>
  );
}

const menuButton = () => screen.getByRole("button", { name: "Open menu", hidden: true });

describe("MobileNavbar", () => {
  it("[DSN-110] closed: the bar has the brand, a Contact link and the Open menu button (collapsed)", () => {
    render(<Live />);
    expect(screen.getByText("Alex R.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Contact" }).getAttribute("href")).toBe("#contact");
    expect(menuButton().getAttribute("aria-expanded")).toBe("false");
    expect(menuButton().getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
    const line = document.querySelector<HTMLElement>('[data-slot="scroll-progress"]')!;
    expect(line.style.width).toBe("32%");
  });

  it("[DSN-110] the menu button opens the menu sheet: a modal dialog named Menu with the section links", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Live onOpenChange={onOpenChange} />);
    await user.click(menuButton());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(dialog.getAttribute("data-side")).toBe("right");
    expect(menuButton().getAttribute("aria-expanded")).toBe("true");
    const nav = within(dialog).getByRole("navigation", { name: "On this page" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual([
      "Experience",
      "Projects",
      "GitHub",
      "Let’s Talk",
    ]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "#experience",
      "#projects",
      "#github",
      "#contact",
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([
      null,
      "location",
      null,
      null,
    ]);
    expect(within(dialog).getByText("Alex Rivera")).toBeTruthy();
    expect(within(dialog).getByText("Software Engineer · Lisbon")).toBeTruthy();
    expect(within(dialog).getByText("Footer slot")).toBeTruthy();
  });

  it("[DSN-110] Escape closes it and focus returns to the menu button", async () => {
    const user = userEvent.setup();
    render(<Live />);
    await user.click(menuButton());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(menuButton());
  });

  it("[DSN-110] the Close menu button closes it and returns focus", async () => {
    const user = userEvent.setup();
    render(<Live />);
    await user.click(menuButton());
    await user.click(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(menuButton());
  });

  it("[DSN-110] activating a section link closes the menu", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Live onOpenChange={onOpenChange} />);
    await user.click(menuButton());
    await user.click(screen.getByRole("link", { name: "GitHub" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("[DSN-110] focus moves into the sheet and stays there with Tab and Shift+Tab", async () => {
    const user = userEvent.setup();
    render(<Live />);
    await user.click(menuButton());
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 8; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("[DSN-110] passes axe closed and open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Live />);
    expect(await axe(container)).toHaveNoViolations();
    await user.click(menuButton());
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
