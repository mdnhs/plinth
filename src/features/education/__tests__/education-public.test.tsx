import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EducationItem } from "../components/public/education-item";
import { EducationSection } from "../components/public/education-section";
import type { EducationPayload } from "../server/public-view";

const sample: EducationPayload = {
  type: "degree",
  degree: "BSc in Computer Science and Engineering",
  institution: "Westbrook Institute of Technology",
  location: "Lisbon, Portugal",
  years: "2019 - 2023",
  programLine: "4-year program · Graduated 2023",
  result: "",
  logo: {
    url: "https://cdn.example.com/uploads/a-w128.webp",
    url2x: "https://cdn.example.com/uploads/a-w256.webp",
  },
};

describe("EducationSection", () => {
  it("[EDU-060] renders the section with id education, the title and the intro, and no View all link", () => {
    const { container } = render(
      <EducationSection
        entries={[sample]}
        title="Education"
        intro="The formal training behind the work."
      />,
    );
    const section = container.querySelector("section#education")!;
    expect(section).toHaveClass("scroll-mt-14");
    expect(section).toHaveAttribute("aria-labelledby", "education-title");
    expect(screen.getByRole("heading", { level: 2, name: "Education" })).toHaveAttribute(
      "id",
      "education-title",
    );
    expect(screen.getByText("The formal training behind the work.")).toBeInTheDocument();
    expect(within(section as HTMLElement).queryByRole("link")).toBeNull();
  });

  it("[EDU-086] is a list of article items with the degree as the heading", () => {
    render(<EducationSection entries={[sample, { ...sample, degree: "MSc" }]} title="Education" />);
    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]!.querySelector("article")).not.toBeNull();
    expect(within(items[1]!).getByRole("heading", { level: 3 })).toHaveTextContent("MSc");
  });
});

describe("EducationItem", () => {
  it("[EDU-062] shows the degree heading, institution and location, program line and years badge", () => {
    const { container } = render(<EducationItem entry={sample} />);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(sample.degree);
    expect(container.querySelector('[data-slot="education-institution"]')!.textContent).toBe(
      "Westbrook Institute of Technology  ·  Lisbon, Portugal",
    );
    expect(container.querySelector('[data-slot="education-program"]')).toHaveTextContent(
      "4-year program · Graduated 2023",
    );
    expect(container.querySelector('[data-slot="education-years"]')).toHaveTextContent(
      "2019 - 2023",
    );
    expect(container.querySelector('[data-slot="education-logo"] img')).toHaveAttribute("alt", "");
  });

  it("[EDU-062] leaves the location out when it is empty", () => {
    const { container } = render(<EducationItem entry={{ ...sample, location: "" }} />);
    expect(container.querySelector('[data-slot="education-institution"]')!.textContent).toBe(
      "Westbrook Institute of Technology",
    );
  });

  it("[EDU-062] without a logo falls back to the initials tile with the first grapheme", () => {
    const { container } = render(
      <EducationItem entry={{ ...sample, institution: "ঢাকা বিশ্ববিদ্যালয়", logo: null }} />,
    );
    expect(container.querySelector('[data-slot="education-logo-initials"]')).toHaveTextContent(
      "ঢাবি",
    );
  });

  it("[EDU-063] a course uses the 40 logo frame and the Label/Strong title", () => {
    const { container } = render(
      <EducationItem entry={{ ...sample, type: "course", degree: "Advanced React" }} />,
    );
    expect(container.querySelector('[data-slot="education-logo"]')).toHaveClass("size-10");
    const title = screen.getByRole("heading", { level: 3 });
    expect(title).toHaveClass("text-label-strong");
    expect(title).not.toHaveClass("text-heading-h3");
  });

  it("[EDU-063] a certificate uses the same smaller style", () => {
    render(<EducationItem entry={{ ...sample, type: "certificate", degree: "AWS SAA" }} />);
    expect(screen.getByRole("heading", { level: 3 })).toHaveClass("text-label-strong");
  });

  it("[EDU-062] a degree uses the 56/48 logo frame and the Heading/H3 title", () => {
    const { container } = render(<EducationItem entry={sample} />);
    expect(container.querySelector('[data-slot="education-logo"]')).toHaveClass(
      "size-12",
      "md:size-14",
    );
    expect(screen.getByRole("heading", { level: 3 })).toHaveClass("text-heading-h3");
  });
});
