import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { richTextClassName } from "@/shared/ui/rich-text-content";
import { AboutActions } from "../components/public/about-actions";
import { PageBody } from "../components/public/page-body";
import { PageHeader } from "../components/public/page-header";
import type { PublicPage } from "../schemas/pages";
import { aboutJsonLd } from "../server/about-json-ld";
import { pageRouteDecision, pageRouteKey } from "../server/route-status";

const buildMetadata = vi.fn(async (input: Record<string, unknown>) => ({
  title: input.title,
  description: input.description,
  alternates: { canonical: `https://alexrivera.dev${input.path as string}` },
}));
vi.mock("@/features/seo", () => ({
  buildMetadata: (input: Record<string, unknown>) => buildMetadata(input),
  buildRootMetadata: async () => ({
    title: { default: "Alex Rivera", template: "%s · Alex Rivera" },
  }),
}));
const { buildPageMetadata } = await import("../server/page-metadata");

const slot = (root: ParentNode, name: string) =>
  root.querySelector<HTMLElement>(`[data-slot="${name}"]`);

const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

const page = (over: Partial<PublicPage> = {}): PublicPage => ({
  key: "privacy",
  title: "Privacy Policy",
  intro: "How this site handles your information.",
  body: doc("We keep little about you."),
  bodyText: "We keep little about you.",
  contentUpdatedAt: "2026-11-24T10:00:00.000Z",
  options: null,
  seo: { metaTitle: null, metaDescription: null, indexed: true },
  mediaBaseUrl: null,
  ...over,
});

describe("PageHeader", () => {
  it("[PGS-110] the back link is named Home (the arrow is decorative) and the title is the page's one h1", () => {
    render(<PageHeader title="About" intro="Software engineer in Lisbon." />);
    const home = screen.getByRole("link", { name: "Home" });
    expect(home).toHaveAttribute("href", "/");
    expect(home.querySelector("[aria-hidden='true']")?.textContent).toBe("← ");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("About");
  });

  it("[PGS-090] shows the last-updated line on the legal pages and leaves the intro out when empty", () => {
    const { container } = render(
      <PageHeader title="Terms" intro="" lastUpdated="Last updated · Nov 24, 2026" />,
    );
    expect(slot(container, "page-last-updated")).toHaveTextContent("Last updated · Nov 24, 2026");
    expect(slot(container, "page-intro")).toBeNull();
  });

  it("[PGS-080] About has no last-updated line; the intro shows under the title", () => {
    const { container } = render(<PageHeader title="About" intro="Hi there." />);
    expect(slot(container, "page-last-updated")).toBeNull();
    expect(slot(container, "page-intro")).toHaveTextContent("Hi there.");
  });
});

describe("PageBody", () => {
  it("[PGS-092] renders the body with the page variant of the rich text", () => {
    const { container } = render(<PageBody doc={doc("Hello")} />);
    expect(container.querySelector('[data-slot="rich-text"]')).toHaveAttribute(
      "data-variant",
      "page",
    );
  });

  it("[PGS-092] the page variant: blocks 16 apart, Body/Default foreground-secondary, h2 Heading/H3, long words break anywhere", () => {
    const cls = richTextClassName("page");
    for (const token of [
      "gap-space-4",
      "text-body-default",
      "text-foreground-secondary",
      "[&_h2]:text-heading-h3",
      "[&_h3]:text-heading-h4",
      "[&_ul]:pl-[22.5px]",
      "[overflow-wrap:anywhere]!",
    ])
      expect(cls.split(" ")).toContain(token);
  });

  it("[PGS-082] without a body only the children (the About actions) render", () => {
    const { container } = render(
      <PageBody doc={null}>
        <p>actions</p>
      </PageBody>,
    );
    expect(container.querySelector('[data-slot="rich-text"]')).toBeNull();
    expect(screen.getByText("actions")).toBeInTheDocument();
  });
});

describe("AboutActions", () => {
  it("[PGS-081] Download resume opens the PDF in a new tab and says so; Contact me follows the contact link", () => {
    render(<AboutActions resumeHref="https://media.test/resume.pdf" contactHref="/#contact" />);
    const resume = screen.getByRole("link", { name: /Download resume/ });
    expect(resume).toHaveAttribute("href", "https://media.test/resume.pdf");
    expect(resume).toHaveAttribute("target", "_blank");
    expect(resume.getAttribute("rel")).toContain("noopener");
    // jsdom drops the space that starts the visually hidden text; browsers keep it (checked in the e2e).
    expect(resume).toHaveAccessibleName(/^Download resume ?\(PDF, opens in a new tab\)$/);
    expect(resume).toHaveAttribute("data-variant", "outline");
    const contact = screen.getByRole("link", { name: "Contact me" });
    expect(contact).toHaveAttribute("href", "/#contact");
    expect(contact).toHaveAttribute("data-variant", "ghost");
  });

  it("[PGS-081] shows only the resume without a contact link, and nothing without either", () => {
    const { container, rerender } = render(
      <AboutActions resumeHref="https://media.test/resume.pdf" contactHref={null} />,
    );
    expect(screen.queryByRole("link", { name: "Contact me" })).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    rerender(<AboutActions resumeHref={null} contactHref={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("About JSON-LD", () => {
  const person = {
    fullName: "Alex Rivera",
    headline: "Software engineer",
    avatarUrl: "https://media.test/avatar.webp",
    avatarVariants: [
      { width: 256, url: "https://media.test/avatar-w256.webp" },
      { width: 512, url: "https://media.test/avatar-w512.webp" },
    ],
    socialLinks: [
      { url: "https://github.com/alex", enabled: true },
      { url: "mailto:alex@example.com", enabled: true },
      { url: "https://x.com/alex", enabled: false },
    ],
  };

  it("[PGS-103] is a ProfilePage whose mainEntity is the owner Person with the 512 avatar and web social links", () => {
    expect(aboutJsonLd(person, "https://alexrivera.dev/")).toEqual({
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: "https://alexrivera.dev/about",
      mainEntity: {
        "@type": "Person",
        name: "Alex Rivera",
        jobTitle: "Software engineer",
        url: "https://alexrivera.dev/",
        image: "https://media.test/avatar-w512.webp",
        sameAs: ["https://github.com/alex"],
      },
    });
  });

  it("[PGS-103] leaves out the job title, image and sameAs when the profile has none", () => {
    const ld = aboutJsonLd(
      { ...person, headline: " ", avatarUrl: null, avatarVariants: [], socialLinks: [] },
      "https://alexrivera.dev",
    );
    expect(ld.mainEntity).toEqual({
      "@type": "Person",
      name: "Alex Rivera",
      url: "https://alexrivera.dev/",
    });
  });

  it("[PGS-103] only the About route renders the JSON-LD, behind the Structured data switch", () => {
    const app = join(process.cwd(), "src", "app", "(site)");
    const about = readFileSync(join(app, "about", "page.tsx"), "utf8");
    expect(about).toMatch(/structuredDataEnabled && profile/);
    expect(about).toContain("<JsonLd data={jsonLd} />");
    for (const file of [join(app, "_pages", "legal-page.tsx"), join(app, "not-found.tsx")])
      expect(readFileSync(file, "utf8")).not.toContain("JsonLd");
  });
});

describe("page metadata", () => {
  it("[PGS-083] title and description fall back from the meta fields to the title, the intro and the body text", async () => {
    await buildPageMetadata("about", page({ key: "about", title: "About", intro: "Hi." }));
    expect(buildMetadata).toHaveBeenLastCalledWith({
      path: "/about",
      title: "About",
      description: "Hi.",
    });
    await buildPageMetadata(
      "privacy",
      page({ intro: "", seo: { metaTitle: null, metaDescription: null, indexed: true } }),
    );
    expect(buildMetadata).toHaveBeenLastCalledWith({
      path: "/privacy",
      title: "Privacy Policy",
      description: "We keep little about you.",
    });
    await buildPageMetadata(
      "terms",
      page({ seo: { metaTitle: "Site terms", metaDescription: "The rules.", indexed: true } }),
    );
    expect(buildMetadata).toHaveBeenLastCalledWith({
      path: "/terms",
      title: "Site terms",
      description: "The rules.",
    });
  });

  it("[PGS-093] In Google off adds noindex; a hidden page gets the 404 head", async () => {
    const off = await buildPageMetadata(
      "privacy",
      page({ seo: { metaTitle: null, metaDescription: null, indexed: false } }),
    );
    expect(off.robots).toEqual({ index: false, follow: true });
    const on = await buildPageMetadata("privacy", page());
    expect(on.robots).toBeUndefined();
    const hidden = await buildPageMetadata("terms", null);
    expect(hidden.title).toEqual({ absolute: "Page not found · Alex Rivera" });
  });
});

describe("route status (proxy)", () => {
  it("[PGS-072] only /about, /privacy and /terms are checked", () => {
    expect(pageRouteKey("/about")).toBe("about");
    expect(pageRouteKey("/privacy")).toBe("privacy");
    expect(pageRouteKey("/terms")).toBe("terms");
    for (const path of ["/", "/about/x", "/abouts", "/experience"])
      expect(pageRouteKey(path)).toBeNull();
  });

  it("[PGS-072] the decision follows the status read and fails open when the read throws or is slow", async () => {
    const lookup = vi.fn();
    lookup.mockResolvedValueOnce({ kind: "missing" });
    expect(await pageRouteDecision("/privacy", lookup)).toEqual({ kind: "missing" });
    expect(lookup).toHaveBeenLastCalledWith("privacy");
    lookup.mockResolvedValueOnce({ kind: "pass" });
    expect(await pageRouteDecision("/about", lookup)).toEqual({ kind: "pass" });
    expect(await pageRouteDecision("/projects", lookup)).toBeNull();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await pageRouteDecision("/terms", vi.fn().mockRejectedValue(new Error("down")))).toEqual(
      { kind: "pass" },
    );
    const slow = vi.fn(
      () => new Promise<{ kind: "missing" }>((r) => setTimeout(() => r({ kind: "missing" }), 5000)),
    );
    expect(await pageRouteDecision("/terms", slow, 50)).toEqual({ kind: "pass" });
    error.mockRestore();
  });

  it("[PGS-072] the proxy matches the three page URLs and rewrites a missing page to the global 404", () => {
    const proxy = readFileSync(join(process.cwd(), "src", "proxy.ts"), "utf8");
    for (const path of ['"/about"', '"/privacy"', '"/terms"']) expect(proxy).toContain(path);
    expect(proxy).toContain('from "@/features/pages/proxy"');
    expect(proxy).toMatch(/pageRouteDecision\(pathname\)/);
  });
});
