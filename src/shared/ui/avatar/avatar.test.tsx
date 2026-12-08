import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { Avatar, initialsOf } from "./avatar";

const src = { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" };

describe("initialsOf", () => {
  it("[DSN-102] first letters of up to two words, uppercase", () => {
    expect(initialsOf("sourab ahmed")).toBe("SA");
    expect(initialsOf("Ada")).toBe("A");
    expect(initialsOf("  Mary Jane Watson ")).toBe("MJ");
    expect(initialsOf("")).toBe("");
    expect(initialsOf("Ada Lovelace Byron")).toBe("AL");
    expect(initialsOf("李 小龍")).toBe("李小");
    expect(initialsOf("émile zola")).toBe("ÉZ");
  });
});

describe("Avatar", () => {
  const sizes = [
    [24, "size-6", "text-label-badge-small"],
    [32, "size-8", "text-label-badge"],
    [40, "size-10", "text-label-strong"],
    [48, "size-12", "text-label-strong"],
  ] as const;
  for (const [size, box, text] of sizes) {
    it(`[DSN-102] initials ${size}: ${box}, brand-muted circle, ${text} foreground`, () => {
      render(<Avatar name="Sourab Ahmed" size={size} />);
      const el = screen.getByRole("img", { name: "Sourab Ahmed" });
      for (const c of [
        box,
        "rounded-full",
        "bg-brand-muted",
        "text-foreground",
        text,
        "overflow-hidden",
      ])
        expect(el.className).toContain(c);
      expect(el.textContent).toBe("SA");
    });
  }

  it("[DSN-102] image: local source, cover, fills the circle, named after `name`", () => {
    render(<Avatar name="Sourab Ahmed" src={src} size={32} />);
    const el = screen.getByRole("img", { name: "Sourab Ahmed" });
    const img = el.querySelector("img")!;
    expect(img.getAttribute("alt")).toBe("");
    expect(img.className).toContain("object-cover");
    expect(img.className).toContain("size-full");
    expect(decodeURIComponent(img.getAttribute("src")!)).toContain(
      "/design-system/avatar-owner.png",
    );
    expect(el.textContent).toBe("");
    expect(el.className).not.toContain("bg-brand-muted");
  });

  it("[MSG-009] tint fills: brand-muted by default, tint-blue, muted and warning-subtle; a picture has none", () => {
    const tints = [
      [undefined, "bg-brand-muted"],
      ["brand", "bg-brand-muted"],
      ["blue", "bg-tint-blue"],
      ["muted", "bg-muted"],
      ["warning", "bg-warning-subtle"],
    ] as const;
    const fills = ["bg-brand-muted", "bg-tint-blue", "bg-muted", "bg-warning-subtle"];
    for (const [tint, fill] of tints) {
      const { unmount } = render(<Avatar name="Sample sender" size={36} tint={tint} />);
      const el = screen.getByRole("img", { name: "Sample sender" });
      const classes = el.className.split(/\s+/);
      expect(classes).toContain(fill);
      for (const other of fills) if (other !== fill) expect(classes).not.toContain(other);
      expect(classes).toContain("text-foreground");
      expect(el.textContent).toBe("SS");
      unmount();
    }
    render(<Avatar name="Sample sender" size={36} tint="blue" src={src} />);
    expect(screen.getByRole("img", { name: "Sample sender" }).className).not.toContain(
      "bg-tint-blue",
    );
  });

  it("[MSG-009] given initials replace the derived ones (the inbox's first-and-last-word initials)", () => {
    render(<Avatar name="Sample sender A" initials="SA" size={36} tint="blue" />);
    expect(screen.getByRole("img", { name: "Sample sender A" }).textContent).toBe("SA");
  });

  it("[MSG-009] a blank initials override falls back to the derived initials", () => {
    render(<Avatar name="Sample sender" initials="  " size={36} />);
    expect(screen.getByRole("img", { name: "Sample sender" }).textContent).toBe("SS");
  });

  it("[MSG-051] the inbox list's 36 avatar takes the 32 initials style (Label/Badge, 95:2346)", () => {
    render(<Avatar name="Sample sender A" size={36} initialsStyle="badge" />);
    const classes = screen.getByRole("img", { name: "Sample sender A" }).className.split(/\s+/);
    expect(classes).toContain("size-9");
    expect(classes).toContain("text-label-badge");
    expect(classes).not.toContain("text-label-strong");
  });

  it("[MSG-066] the 52 size (the mobile detail sender 109:5281): size-13, Label/Strong", () => {
    render(<Avatar name="Sample sender A" size={52} />);
    const classes = screen.getByRole("img", { name: "Sample sender A" }).className.split(/\s+/);
    expect(classes).toContain("size-13");
    expect(classes).toContain("text-label-strong");
  });

  it("[MSG-052] the 44 size (the inbox detail header 95:2390): size-11, Label/Strong", () => {
    render(<Avatar name="Sample sender A" size={44} />);
    const classes = screen.getByRole("img", { name: "Sample sender A" }).className.split(/\s+/);
    expect(classes).toContain("size-11");
    expect(classes).toContain("text-label-strong");
  });

  it("[DSN-104] an empty or blank name falls back to ? initials and the name Avatar", () => {
    for (const name of ["", "   "]) {
      const { unmount } = render(<Avatar name={name} size={32} />);
      const el = screen.getByRole("img", { name: "Avatar" });
      expect(el.textContent).toBe("?");
      unmount();
    }
  });

  it("[TST-062] tint fills (brand-muted default, warning-subtle, muted) and the initials override", () => {
    const tints = [
      [undefined, "bg-brand-muted"],
      ["brand", "bg-brand-muted"],
      ["warning", "bg-warning-subtle"],
      ["muted", "bg-muted"],
    ] as const;
    for (const [tint, fill] of tints) {
      const { unmount } = render(
        <Avatar name="Teammate name" size={40} tint={tint} initials="HS" />,
      );
      const el = screen.getByRole("img", { name: "Teammate name" });
      const classes = el.className.split(/\s+/);
      expect(classes).toContain(fill);
      for (const other of ["bg-brand-muted", "bg-warning-subtle", "bg-muted"])
        if (other !== fill) expect(classes).not.toContain(other);
      expect(classes).toContain("text-foreground");
      expect(el.textContent).toBe("HS");
      unmount();
    }
    // A blank override falls back to the derived initials; a picture has no fill whatever the tint.
    const { unmount } = render(<Avatar name="Teammate name" size={40} initials="  " />);
    expect(screen.getByRole("img", { name: "Teammate name" }).textContent).toBe("TN");
    unmount();
    render(<Avatar name="Teammate name" size={40} tint="warning" src={src} />);
    const pictured = screen.getByRole("img", { name: "Teammate name" });
    expect(pictured.className).not.toContain("bg-warning-subtle");
    expect(pictured.textContent).toBe("");
  });

  it("[DSN-104] has role img named by `name` for both types; axe clean", async () => {
    const { container } = render(
      <>
        <Avatar name="Sourab Ahmed" size={24} />
        <Avatar name="Sourab Ahmed" src={src} size={48} />
      </>,
    );
    expect(screen.getAllByRole("img", { name: "Sourab Ahmed" })).toHaveLength(2);
    expect(await axe(container)).toHaveNoViolations();
  });
});
