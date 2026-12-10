import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteFooterView } from "../components/public/site-footer-view";
import { NotFoundView } from "../components/public/not-found-view";
import type { FooterView } from "../schemas/pages";

const drawn: FooterView = {
  wordmark: ["Alex", "Rivera"],
  links: [
    { id: "experience", label: "Experience", href: "/#experience" },
    { id: "projects", label: "Projects", href: "/#projects" },
    { id: "github", label: "GitHub", href: "/#github" },
    { id: "stack", label: "Stack", href: "/#stack" },
    { id: "education", label: "Education", href: "/#education" },
    { id: "blog", label: "Blog", href: "/#blog" },
    { id: "contact", label: "Contact", href: "/#contact" },
  ],
  copyright: "© 2026 Alex Rivera.",
  legal: [
    { id: "license", label: "License", href: "https://example.com/license" },
    { id: "privacy", label: "Privacy Policy", href: "/privacy" },
    { id: "terms", label: "Terms", href: "/terms" },
  ],
};

const slot = (root: ParentNode, name: string) =>
  root.querySelectorAll<HTMLElement>(`[data-slot="${name}"]`);

describe("SiteFooterView", () => {
  it("[PGS-060] renders one contentinfo footer preceded by exactly one hatch divider", () => {
    const { container } = render(<SiteFooterView view={drawn} />);
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
    expect(slot(container, "site-footer-divider")).toHaveLength(1);
    const footer = screen.getByRole("contentinfo");
    // The divider comes right before the footer rows, inside the footer element.
    expect(footer.firstElementChild).toHaveAttribute("data-slot", "site-footer-divider");
    expect(slot(container, "site-footer-row")).toHaveLength(1);
    expect(slot(container, "site-footer-bottom-row")).toHaveLength(1);
  });

  it("[PGS-061] reads the wordmark once: the visual lines are aria-hidden, the full name is visually hidden text", () => {
    const { container } = render(<SiteFooterView view={drawn} />);
    const wordmark = slot(container, "site-footer-wordmark")[0]!;
    const lines = slot(wordmark, "site-footer-wordmark-line");
    expect([...lines].map((l) => l.textContent)).toEqual(["Alex", "Rivera"]);
    for (const line of lines) expect(line.closest("[aria-hidden='true']")).not.toBeNull();
    const hidden = wordmark.querySelector(".sr-only")!;
    expect(hidden.textContent).toBe("Alex Rivera");
    expect(hidden.closest("[aria-hidden='true']")).toBeNull();
  });

  it("[PGS-061] renders a one-word name as a single line", () => {
    const { container } = render(<SiteFooterView view={{ ...drawn, wordmark: ["Cher"] }} />);
    expect(slot(container, "site-footer-wordmark-line")).toHaveLength(1);
  });

  it("[PGS-062] lists the section links in order with their hrefs inside a nav labelled Footer", () => {
    render(<SiteFooterView view={drawn} />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(drawn.links.map((l) => l.label));
    expect(links.map((l) => l.getAttribute("href"))).toEqual(drawn.links.map((l) => l.href));
  });

  it("[PGS-062] leaves the nav row out when there is no item", () => {
    const { container } = render(<SiteFooterView view={{ ...drawn, links: [] }} />);
    expect(screen.queryByRole("navigation", { name: "Footer" })).toBeNull();
    expect(slot(container, "site-footer-nav")).toHaveLength(0);
  });

  it("[PGS-065] shows the copyright, the legal links in drawn order and a separator only between two links", () => {
    const { container } = render(<SiteFooterView view={drawn} />);
    expect(slot(container, "site-footer-copyright")[0]).toHaveTextContent("© 2026 Alex Rivera.");
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(
      within(legal)
        .getAllByRole("link")
        .map((l) => l.textContent?.replace(/\s*\(.*\)/, "")),
    ).toEqual(["License", "Privacy Policy", "Terms"]);
    const separators = slot(container, "site-footer-legal-separator");
    expect(separators).toHaveLength(2);
    for (const s of separators) expect(s).toHaveAttribute("aria-hidden", "true");
  });

  it("[PGS-065] opens an external License in a new tab with noopener noreferrer and says so", () => {
    render(<SiteFooterView view={drawn} />);
    const license = screen.getByRole("link", { name: /License/ });
    expect(license).toHaveAttribute("target", "_blank");
    expect(license).toHaveAttribute("rel", "noopener noreferrer");
    expect(license).toHaveTextContent("(opens in a new tab)");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).not.toHaveAttribute("target");
  });

  it("[PGS-065] a site-relative License stays in the same tab", () => {
    render(
      <SiteFooterView
        view={{ ...drawn, legal: [{ id: "license", label: "MIT", href: "/license" }] }}
      />,
    );
    expect(screen.getByRole("link", { name: "MIT" })).not.toHaveAttribute("target");
  });

  it("[PGS-065] without legal links the bar keeps the copyright and Back to top, and no separator", () => {
    const { container } = render(<SiteFooterView view={{ ...drawn, legal: [] }} />);
    expect(screen.queryByRole("navigation", { name: "Legal" })).toBeNull();
    expect(slot(container, "site-footer-legal-separator")).toHaveLength(0);
    expect(slot(container, "site-footer-copyright")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Back to top" })).toBeInTheDocument();
  });

  it("[PGS-066] Back to top is a plain anchor to the #top target with the arrow-up-01 icon", () => {
    render(<SiteFooterView view={drawn} />);
    const top = screen.getByRole("link", { name: "Back to top" });
    expect(top).toHaveAttribute("href", "#top");
    expect(top.querySelector("svg")).not.toBeNull();
  });
});

describe("NotFoundView", () => {
  const copy = {
    title: "This page wandered off.",
    message: "The link might be broken, or the page may have moved.",
  };

  it("[PGS-071] renders the decorative numeral, the title as the h1, the message and both actions", () => {
    const { container } = render(
      <NotFoundView copy={copy} contactHref="/#contact" navbar={<div data-slot="nav" />} />,
    );
    expect(slot(container, "not-found-numeral")[0]).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(copy.title);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText(copy.message)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Contact me" })).toHaveAttribute("href", "/#contact");
    expect(slot(container, "nav")).toHaveLength(1);
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("[PGS-064] leaves Contact me out without a contact link", () => {
    render(<NotFoundView copy={copy} contactHref={null} navbar={null} />);
    expect(screen.queryByRole("link", { name: "Contact me" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back home" })).toBeInTheDocument();
  });
});

describe("public pages chrome", () => {
  const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
  const PRESENCE_BARRELS = [
    "@/features/experience",
    "@/features/projects",
    "@/features/education",
    "@/features/tech-stack",
  ];

  it("[PGS-062] the site layout and the global 404 load every presence-registering barrel", () => {
    for (const file of ["src/app/(site)/layout.tsx", "src/app/global-not-found.tsx"]) {
      const source = read(file);
      for (const barrel of PRESENCE_BARRELS) {
        expect(source, `${file} imports ${barrel}`).toMatch(
          new RegExp(`^import "${barrel.replace("/", "\\/")}";$`, "m"),
        );
      }
    }
  });

  it("[PGS-060] the footer is rendered by the site layout and the global 404 only, never by a page", () => {
    expect(read("src/app/(site)/layout.tsx")).toContain("<SiteFooter />");
    expect(read("src/app/global-not-found.tsx")).toContain("<SiteFooter />");
    const pages = (
      readdirSync(join(process.cwd(), "src/app/(site)"), { recursive: true }) as string[]
    )
      .filter((f) => f.endsWith(".tsx") && !f.endsWith("layout.tsx"))
      .filter((f) => read(`src/app/(site)/${f}`).includes("SiteFooter"));
    expect(pages).toEqual([]);
  });

  it("[PGS-060] the Experience and Projects pages no longer draw their own divider above the footer", () => {
    for (const file of [
      "src/app/(site)/experience/page.tsx",
      "src/app/(site)/experience/[slug]/page.tsx",
      "src/app/(site)/projects/page.tsx",
      "src/app/(site)/projects/[slug]/page.tsx",
    ]) {
      expect(read(file), file).not.toMatch(/list-divider|detail-footer-divider/);
    }
  });

  it("[PGS-066] the site layout and the global 404 place the focusable #top target first in body", () => {
    for (const file of ["src/app/(site)/layout.tsx", "src/app/global-not-found.tsx"]) {
      expect(read(file), file).toMatch(/<body>\s*<div id="top" tabIndex=\{-1\}/);
    }
  });

  it("[PGS-070] the global 404 is enabled and reads no request data", () => {
    expect(read("next.config.ts")).toMatch(/globalNotFound: true/);
    const source = read("src/app/global-not-found.tsx");
    expect(source).not.toMatch(/next\/headers|cookies\(|headers\(/);
  });

  it("[PGS-113] no public footer or 404 component is a client component", () => {
    const dir = join(process.cwd(), "src/features/pages/components/public");
    for (const file of readdirSync(dir)) {
      expect(read(`src/features/pages/components/public/${file}`), file).not.toMatch(
        /"use client"/,
      );
    }
  });
});
