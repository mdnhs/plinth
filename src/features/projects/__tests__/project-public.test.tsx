import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { axe } from "vitest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { richTextClassName } from "@/shared/ui/rich-text-content/rich-text-classes";
import { toProjectCardData, type ProjectCardData } from "../lib/card";
import { projectCategories } from "../lib/visibility";
import type { PublicProject } from "../schemas/project";
import { ProjectFilter, ProjectListGrid } from "../components/public/project-filter";
import { ProjectGrid } from "../components/public/project-grid";
import { ProjectMeta, stackSummary } from "../components/public/project-meta";
import { ProjectsGridSkeleton } from "../components/public/projects-skeleton";

const media = (n: number) => ({
  url: `https://media.example.test/uploads/2026/p${n}-w1600.webp`,
  variants: [480, 960, 1600].map((width) => ({
    url: `https://media.example.test/uploads/2026/p${n}-w${width}.webp`,
    width,
    height: Math.round((width * 2) / 3),
  })),
});

function project(slug: string, overrides: Partial<PublicProject> = {}): PublicProject {
  return {
    id: slug,
    slug,
    name: slug[0]!.toUpperCase() + slug.slice(1),
    role: "Frontend lead",
    category: "Web apps",
    year: 2025,
    liveUrl: `https://${slug}.example.com`,
    repoUrl: null,
    featured: false,
    cover: media(1),
    coverPattern: null,
    summary: `${slug} summary`,
    impact: "Impact",
    details: structuredClone(EMPTY_RICH_TEXT),
    detailsText: "",
    stack: ["Next.js", "Tailwind CSS", "Accessibility", "Zustand"],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageUrl: null,
    showOnHomepage: true,
    showCaseStudy: true,
    mediaBaseUrl: "https://media.example.test",
    publishedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const all = [
  project("skyvoya"),
  project("tripwell", { category: "Platforms" }),
  project("canvasly", { category: "Plugins", showCaseStudy: false }),
  project("basketly", { category: "Platforms", showCaseStudy: false, liveUrl: null }),
];
const cards: ProjectCardData[] = all.map(toProjectCardData);

/** A mouse (or touch) entering a card: jsdom has no PointerEvent, so the type is set on a plain event. */
function pointerEnter(el: Element, pointerType: "mouse" | "touch") {
  const event = new Event("pointerover", { bubbles: true });
  Object.assign(event, { pointerType });
  // React's onPointerEnter listens to pointerover/pointerout on the root.
  act(() => {
    el.dispatchEvent(event);
  });
}

function mockHover(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

describe("public project cards", () => {
  it("[PRJ-062] the card shows ROLE · YEAR uppercase and the -w960 cover; it links the case study, else the live site, else nothing", () => {
    const [skyvoya, , canvasly, basketly] = cards;
    expect(skyvoya!.meta).toBe("FRONTEND LEAD · 2025");
    expect(skyvoya!.cover).toEqual({
      url: "https://media.example.test/uploads/2026/p1-w960.webp",
      width: 960,
      height: 640,
    });
    expect([skyvoya!.href, skyvoya!.external]).toEqual(["/projects/skyvoya", false]);
    expect([canvasly!.href, canvasly!.external]).toEqual(["https://canvasly.example.com", true]);
    expect([basketly!.href, basketly!.external]).toEqual([null, false]);
    expect(toProjectCardData(project("x", { cover: null })).cover).toBeNull();
  });

  it("[PRJ-062] a live site URL that is not http(s) never becomes a link (render-time guard)", () => {
    const off = { showCaseStudy: false, liveUrl: "javascript:alert(1)" };
    expect(toProjectCardData(project("x", off))).toMatchObject({ href: null, external: false });
    render(<ProjectMeta project={project("x", { liveUrl: "javascript:alert(1)" })} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("WEBSITE")).toBeNull();
  });

  it("[PRJ-062] in the grid: internal link, external new-tab link, and no link nor arrow without targets", () => {
    mockHover(true);
    render(<ProjectGrid projects={cards} label="Projects" />);
    const items = screen
      .getAllByRole("listitem")
      .filter((li) => li.dataset.slot === "project-grid-item");
    expect(within(items[0]!).getByRole("link", { name: "Skyvoya" })).toHaveAttribute(
      "href",
      "/projects/skyvoya",
    );
    const external = within(items[2]!).getByRole("link", { name: "Canvasly" });
    expect(external).toHaveAccessibleDescription("Live site, opens in a new tab");
    expect(external).toHaveAttribute("target", "_blank");
    expect(external).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(items[3]!).queryByRole("link")).toBeNull();
    expect(items[3]!.querySelector("[data-slot=open]")).toBeNull();
    expect(items[0]!.querySelector("[data-slot=open]")).not.toBeNull();
  });
});

describe("project grid hover and dim", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("[PRJ-063] a mouse on a hover-capable device shows the Hover state and dims every other card", () => {
    mockHover(true);
    render(<ProjectGrid projects={cards} label="Projects" />);
    const articles = screen.getAllByRole("article");
    pointerEnter(articles[1]!, "mouse");
    expect(articles[1]).toHaveAttribute("data-active", "true");
    for (const i of [0, 2, 3])
      expect(articles[i]!.querySelector("[data-slot=media]")!.className).toContain("opacity-45");
    expect(articles[1]!.querySelector("[data-slot=media]")!.className).not.toContain("opacity-45");
    // Leaving the grid restores all.
    act(() => {
      screen
        .getByRole("list", { name: "Projects" })
        .dispatchEvent(
          Object.assign(new Event("pointerout", { bubbles: true }), { pointerType: "mouse" }),
        );
    });
    expect(screen.getAllByRole("article").some((a) => a.hasAttribute("data-active"))).toBe(false);
    // Dimming never hides a card from assistive tech.
    expect(screen.getAllByRole("article")).toHaveLength(4);
  });

  it("[PRJ-063] touch input and a device without hover never dim", () => {
    mockHover(true);
    const { unmount } = render(<ProjectGrid projects={cards} label="Projects" />);
    pointerEnter(screen.getAllByRole("article")[0]!, "touch");
    expect(document.querySelector(".opacity-45")).toBeNull();
    unmount();
    mockHover(false);
    render(<ProjectGrid projects={cards} label="Projects" />);
    pointerEnter(screen.getAllByRole("article")[0]!, "mouse");
    expect(document.querySelector(".opacity-45")).toBeNull();
  });

  it("[PRJ-063] keyboard focus inside a card dims the others; focus after a press does not", () => {
    mockHover(true);
    render(<ProjectGrid projects={cards} label="Projects" />);
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => screen.getByRole("link", { name: "Tripwell" }).focus());
    expect(screen.getAllByRole("article")[1]).toHaveAttribute("data-active", "true");
    expect(document.querySelectorAll(".opacity-45")).toHaveLength(3);
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.querySelectorAll(".opacity-45")).toHaveLength(0);
    const link = screen.getByRole("link", { name: "Skyvoya" });
    fireEvent.pointerDown(link);
    act(() => link.focus());
    expect(document.querySelectorAll(".opacity-45")).toHaveLength(0);
  });

  it("[PRJ-063] the mouse leaving the grid keeps the keyboard-focused card active; hover wins while it lasts", () => {
    mockHover(true);
    render(<ProjectGrid projects={cards} label="Projects" />);
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => screen.getByRole("link", { name: "Tripwell" }).focus());
    const articles = screen.getAllByRole("article");
    pointerEnter(articles[3]!, "mouse");
    expect(articles[3]).toHaveAttribute("data-active", "true");
    act(() => {
      screen
        .getByRole("list", { name: "Projects" })
        .dispatchEvent(
          Object.assign(new Event("pointerout", { bubbles: true }), { pointerType: "mouse" }),
        );
    });
    // Focus still sits in Tripwell, so its card shows the Hover state and the others stay dimmed.
    expect(screen.getAllByRole("article")[1]).toHaveAttribute("data-active", "true");
    expect(document.querySelectorAll(".opacity-45")).toHaveLength(3);
  });

  it("[PRJ-086] the grid is a labelled list of articles with the name as heading, axe clean", async () => {
    mockHover(true);
    const { container } = render(
      <ProjectGrid projects={cards} label="Projects" headingLevel={2} />,
    );
    const list = screen.getByRole("list", { name: "Projects" });
    expect(within(list).getAllByRole("article")).toHaveLength(4);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Skyvoya",
      "Tripwell",
      "Canvasly",
      "Basketly",
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("project filter", () => {
  const categories = projectCategories(all);
  beforeEach(() => mockHover(true));
  afterEach(() => vi.unstubAllGlobals());

  function setup(search = "") {
    const onUrlUpdate = vi.fn();
    render(
      <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
        <ProjectFilter categories={categories} />
        <ProjectListGrid projects={cards} categories={categories} />
      </NuqsTestingAdapter>,
    );
    return { onUrlUpdate };
  }

  it("[PRJ-064] chips are All plus the shown categories in first-appearance order; the footnote counts the shown cards", () => {
    setup();
    const group = screen.getByRole("group", { name: "Filter projects by category" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["All", "Web apps", "Platforms", "Plugins"]);
    expect(screen.getByText("Showing 4 projects")).toBeTruthy();
  });

  it("[PRJ-065] a chip sets ?category= with replace and filters in the browser; aria-pressed follows", async () => {
    const { onUrlUpdate } = setup();
    const platforms = screen.getByRole("button", { name: "Platforms" });
    expect(platforms).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    await act(async () => fireEvent.click(platforms));
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0]).toMatchObject({
        queryString: "?category=platforms",
        options: expect.objectContaining({ history: "replace", shallow: true }),
      }),
    );
    expect(platforms).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("article").map((a) => a.querySelector("h2")!.textContent)).toEqual([
      "Tripwell",
      "Basketly",
    ]);
    expect(screen.getByText("Showing 2 projects")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "All" })));
    await waitFor(() => expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe(""));
    expect(screen.getAllByRole("article")).toHaveLength(4);
  });

  it("[PRJ-065] a direct ?category= applies on load; an unknown value shows All", () => {
    setup("?category=plugins");
    expect(screen.getByRole("button", { name: "Plugins" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("Showing 1 project")).toBeTruthy();
  });

  it("[PRJ-065] an unknown ?category= shows All and every project", () => {
    setup("?category=nope");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("article")).toHaveLength(4);
  });

  it("[PRJ-086] the chips are a labelled group, axe clean", async () => {
    const { container } = render(
      <NuqsTestingAdapter>
        <ProjectFilter categories={categories} />
      </NuqsTestingAdapter>,
    );
    expect(screen.getByRole("group", { name: "Filter projects by category" })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("project detail parts", () => {
  it("[PRJ-066] STACK shows the first two items and +N; empty meta columns are left out", () => {
    expect(stackSummary(["Next.js", "Tailwind CSS", "Accessibility", "Zustand"])).toBe(
      "Next.js · Tailwind CSS +2",
    );
    expect(stackSummary(["Next.js", "Tailwind CSS"])).toBe("Next.js · Tailwind CSS");
    expect(stackSummary(["Next.js"])).toBe("Next.js");
    const { container, rerender } = render(<ProjectMeta project={all[0]!} />);
    expect([...container.querySelectorAll("dt")].map((d) => d.textContent)).toEqual([
      "WEBSITE",
      "STACK",
      "IMPACT",
    ]);
    expect(screen.getByRole("link", { name: /skyvoya\.example\.com/ })).toHaveAttribute(
      "href",
      "https://skyvoya.example.com",
    );
    rerender(<ProjectMeta project={project("x", { liveUrl: null, impact: "" })} />);
    expect([...container.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["STACK"]);
    rerender(<ProjectMeta project={project("x", { liveUrl: null, impact: "", stack: [] })} />);
    expect(container.querySelector("dl")).toBeNull();
  });
});

describe("project detail body", () => {
  it("[PRJ-066] a heading after other blocks starts a section 32 apart (12 block gap + 20)", () => {
    const classes = richTextClassName("detail");
    expect(classes).toContain("gap-space-3");
    expect(classes).toContain("[&>*+h2]:mt-space-5");
  });
});

describe("projects loading", () => {
  it("[PRJ-071] four skeleton cards in the grid: media, title bar with the round arrow, two bars, four pills; pulse only without reduced motion", () => {
    const { container } = render(<ProjectsGridSkeleton />);
    const cardsEl = container.querySelectorAll('[data-slot="projects-skeleton-card"]');
    expect(cardsEl).toHaveLength(4);
    for (const card of cardsEl) {
      expect(card.className).toContain("motion-safe:animate-pulse");
      expect(card.querySelector('[data-slot="projects-skeleton-media"]')!.className).toContain(
        "h-[248px]",
      );
      expect(card.querySelector('[data-slot="projects-skeleton-arrow"]')!.className).toContain(
        "size-9 rounded-full",
      );
      expect(
        [...card.querySelectorAll('[data-slot="projects-skeleton-bar"]')].map(
          (b) => b.className.match(/h-\S+ w-\[\d+px\]/)?.[0],
        ),
      ).toEqual(["h-5 w-[160px]", "h-3 w-[340px]", "h-3 w-[260px]"]);
      expect(
        [...card.querySelectorAll<HTMLElement>('[data-slot="projects-skeleton-tag"]')].map(
          (t) => t.style.width,
        ),
      ).toEqual(["56px", "72px", "64px", "32px"]);
    }
    expect(container.firstElementChild!.className).toContain("md:grid-cols-2");
    expect(container.innerHTML).not.toMatch(/animate-spin/);
  });
});
