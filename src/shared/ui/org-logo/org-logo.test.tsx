import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrgLogo, orgInitials } from "./org-logo";

const LOGO = "https://cdn.example.com/uploads/a-w256.webp";

/** The srcset candidate a browser takes for a slot of `px` CSS pixels at `dpr` (smallest `w` >= px x dpr). */
function chosen(img: Element, px: number, dpr: number): string {
  const need = px * dpr;
  const candidates = img
    .getAttribute("srcset")!
    .split(", ")
    .map((c) => {
      const [url, w] = c.split(" ");
      return { url: url!, w: Number.parseInt(w!, 10) };
    })
    .sort((a, b) => a.w - b.w);
  return (candidates.find((c) => c.w >= need) ?? candidates.at(-1)!).url;
}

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
      <OrgLogo name="Kestrel Labs" logoUrl={LOGO} size={56} slot="detail-logo" />,
    );
    const tile = container.querySelector('[data-slot="detail-logo"]');
    expect(tile).toHaveClass("size-14", "bg-background");
    const img = tile!.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("sizes", "56px");
    // The 56px slot takes -w128 at 1x and 2x (64w / 128w) and -w256 from 3x (168 -> 256w).
    expect(chosen(img, 56, 1)).toBe("https://cdn.example.com/uploads/a-w128.webp");
    expect(chosen(img, 56, 2)).toBe("https://cdn.example.com/uploads/a-w128.webp");
    expect(chosen(img, 56, 3)).toBe("https://cdn.example.com/uploads/a-w256.webp");
  });

  it("[EXP-061] the 40px rail logo takes the -w128 variant at 1x and 2x", () => {
    const { container } = render(
      <OrgLogo name="Kestrel Labs" logoUrl={LOGO} size={40} slot="experience-logo" />,
    );
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("sizes", "40px");
    expect(chosen(img, 40, 1)).toBe("https://cdn.example.com/uploads/a-w128.webp");
    expect(chosen(img, 40, 2)).toBe("https://cdn.example.com/uploads/a-w128.webp");
  });

  it("[EDU-062] the institution frame insets the logo (40 in 56 from 768, 35 in 48 at 390), decorative", () => {
    const { container } = render(
      <OrgLogo name="Westbrook" logoUrl={LOGO} size="institution" slot="education-logo" />,
    );
    const frame = container.querySelector('[data-slot="education-logo"]')!;
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame).toHaveClass("size-12", "md:size-14", "bg-background", "border", "rounded-lg");
    const inner = frame.querySelector('[data-slot="education-logo-image"]')!;
    expect(inner).toHaveClass("size-[35px]", "md:size-10");
    const img = inner.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("sizes", "(min-width: 768px) 40px, 35px");
    expect(chosen(img, 40, 1)).toBe("https://cdn.example.com/uploads/a-w128.webp");
    expect(chosen(img, 40, 2)).toBe("https://cdn.example.com/uploads/a-w128.webp");
  });

  it("[EDU-062] without a logo the institution frame holds the initials tile in the frame", () => {
    const { container } = render(
      <OrgLogo
        name="Westbrook Institute of Technology"
        logoUrl={null}
        size="institution"
        slot="education-logo"
      />,
    );
    const frame = container.querySelector('[data-slot="education-logo"]')!;
    expect(frame).toHaveClass("bg-background", "border");
    const tile = frame.querySelector('[data-slot="education-logo-initials"]')!;
    expect(tile).toHaveTextContent("WI");
    expect(tile).toHaveClass("bg-primary", "text-primary-foreground", "size-[35px]", "md:size-10");
    expect(frame.querySelector("img")).toBeNull();
  });

  it("[EDU-063] the small institution frame is 40 with a 28 logo", () => {
    const { container } = render(
      <OrgLogo name="Coursera" logoUrl={LOGO} size="institution-small" slot="education-logo" />,
    );
    const frame = container.querySelector('[data-slot="education-logo"]')!;
    expect(frame).toHaveClass("size-10");
    expect(frame.querySelector('[data-slot="education-logo-image"]')).toHaveClass("size-7");
    expect(container.querySelector("img")).toHaveAttribute("sizes", "28px");
  });
});

describe("orgInitials", () => {
  it("[EDU-062] takes the first grapheme of up to two words, so a Bengali name keeps its vowel sign", () => {
    expect(orgInitials("Westbrook Institute of Technology")).toBe("WI");
    // A code point would give "ঢব" (the vowel signs dropped).
    expect(orgInitials("ঢাকা বিশ্ববিদ্যালয়")).toBe("ঢাবি");
    expect(orgInitials("  ")).toBe("?");
  });
});
