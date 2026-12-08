import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { QuoteCard } from "../components/public/quote-card";
import { TestimonialsSection } from "../components/public/testimonials-section";
import type { TestimonialPayload } from "../server/public-view";

const PHOTO = {
  url: "https://cdn.example.com/uploads/2026/p-w128.webp",
  url2x: "https://cdn.example.com/uploads/2026/p-w256.webp",
};

const item = (over: Partial<TestimonialPayload> = {}): TestimonialPayload => ({
  quote: "Reviews got faster and bugs got rarer.",
  name: "Teammate name",
  role: "Engineering Lead",
  company: "Halcyon",
  roleLine: "Engineering Lead · Halcyon",
  initials: "HS",
  avatar: null,
  ...over,
});

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => item({ name: `Person ${i + 1}`, initials: `P${i + 1}` }));

const renderSection = (list: TestimonialPayload[] = items(3), intro?: string) =>
  render(<TestimonialsSection items={list} title="Testimonials" intro={intro} />);

describe("TestimonialsSection (public)", () => {
  it("[TST-060] renders section#testimonials with the layout title and intro and the sticky-navbar scroll margin", () => {
    const { container } = renderSection(items(3), "What teammates and clients say.");
    const section = container.querySelector("section#testimonials")!;
    expect(section.className).toContain("scroll-mt-14");
    expect(section.getAttribute("aria-labelledby")).toBe("testimonials-title");
    expect(within(section as HTMLElement).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Testimonials",
    );
    expect(section).toHaveTextContent("What teammates and clients say.");
  });

  it("[TST-060] no subtitle without an intro", () => {
    const { container } = renderSection(items(1));
    expect(container.querySelector('[data-slot="section-header"] p')).toBeNull();
  });

  it("[TST-086] one list, one item per testimonial holding a figure with a blockquote and a figcaption", async () => {
    const { container } = renderSection(items(3));
    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(1);
    const lis = within(lists[0]!).getAllByRole("listitem");
    expect(lis).toHaveLength(3);
    for (const li of lis) {
      const figure = li.querySelector(":scope > figure")!;
      expect(figure).not.toBeNull();
      expect(figure.querySelector("blockquote")).toHaveTextContent(
        "Reviews got faster and bugs got rarer.",
      );
      expect(figure.querySelector("figcaption")).not.toBeNull();
    }
    expect(within(lis[1]!).getByRole("figure")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[TST-063] the grid: one column, two from md, three from lg, gap 16, cells stretched", () => {
    renderSection(items(3));
    const list = screen.getByRole("list");
    for (const c of ["grid", "grid-cols-1", "md:grid-cols-2", "lg:grid-cols-3", "gap-space-4"])
      expect(list.className.split(/\s+/)).toContain(c);
    expect(list.className).not.toContain("items-start");
  });

  it("[TST-063] an odd last card spans both columns at md and one at lg; even counts span nothing", () => {
    const spans = (n: number) => {
      const { unmount } = renderSection(items(n));
      const out = screen
        .getAllByRole("listitem")
        .map((li) => li.className.split(/\s+/).filter((c) => c.includes("col-span")));
      unmount();
      return out;
    };
    expect(spans(1)).toEqual([["md:col-span-2", "lg:col-span-3"]]);
    expect(spans(2)).toEqual([[], []]);
    expect(spans(3)).toEqual([[], [], ["md:col-span-2", "lg:col-span-1"]]);
    expect(spans(4)).toEqual([[], [], [], []]);
    expect(spans(5)).toEqual([[], [], [], [], ["md:col-span-2", "lg:col-span-1"]]);
  });
});

describe("QuoteCard (public)", () => {
  const card = (over: Partial<TestimonialPayload> = {}, index = 0) =>
    render(
      <ul>
        <QuoteCard item={item(over)} index={index} />
      </ul>,
    );

  it("[TST-062] the quote mark is decorative; the quote, the name and the role line are printed whole", () => {
    const long = "A long quote ".repeat(30).trim();
    card({ quote: long });
    const mark = document.querySelector('[data-slot="quote-card-mark"]')!;
    expect(mark).toHaveTextContent("“");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark.className).toContain("text-display-quote");
    expect(mark.className).toContain("text-border-strong");
    const quote = document.querySelector("blockquote")!;
    expect(quote).toHaveTextContent(long);
    expect(quote.className).not.toMatch(/truncate|line-clamp/);
    expect(document.querySelector('[data-slot="quote-card-name"]')).toHaveTextContent(
      "Teammate name",
    );
    expect(document.querySelector('[data-slot="quote-card-role"]')).toHaveTextContent(
      "Engineering Lead · Halcyon",
    );
  });

  it("[TST-062] without a photo the initials Avatar in the tint of the display index, hidden from assistive tech", () => {
    const fills = ["bg-brand-muted", "bg-warning-subtle", "bg-muted", "bg-brand-muted"];
    for (const [index, fill] of fills.entries()) {
      const { unmount } = card({ initials: "PD" }, index);
      const avatar = document.querySelector('[data-slot="avatar"]')!;
      expect(avatar.className.split(/\s+/)).toContain(fill);
      expect(avatar).toHaveTextContent("PD");
      expect(avatar.closest('[aria-hidden="true"]')).not.toBeNull();
      unmount();
    }
  });

  it("[TST-062] a photo shows the -w128 / -w256 variants as a decorative cover image in the 40px circle", () => {
    card({ avatar: PHOTO });
    const img = document.querySelector('[data-slot="avatar"] img')!;
    expect(img).toHaveAttribute("alt", "");
    expect(img.className).toContain("object-cover");
    const srcset = img.getAttribute("srcset")!;
    expect(srcset).toContain("p-w128.webp");
    expect(srcset).toContain("p-w256.webp");
    expect(srcset).not.toContain("p-w512.webp");
    expect(img.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="avatar"]')!.className).toContain("size-10");
  });

  it("[TST-062] an empty role line is left out (the name alone beside the avatar)", () => {
    card({ role: "", company: "", roleLine: "" });
    expect(document.querySelector('[data-slot="quote-card-role"]')).toBeNull();
    expect(document.querySelector('[data-slot="quote-card-name"]')).toHaveTextContent(
      "Teammate name",
    );
  });
});
