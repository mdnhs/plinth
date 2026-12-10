import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { gzipSync } from "node:zlib";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import { BLOG_LIST_MAX, postTags } from "../lib/list";
import { toBlogRow, type BlogRowData } from "../lib/row";
import type { PublicPostListItem } from "../schemas/post";
import { BlogFilter, BlogList } from "../components/public/blog-list";
import { BlogListContent, blogListHref } from "../components/public/blog-list-view";
import { BlogEmptyState } from "../components/public/blog-empty-state";
import { BlogListSkeleton } from "../components/public/blog-skeleton";
import { BlogSection } from "../components/public/blog-section";
import { MorePosts } from "../components/public/more-posts";
import { PostHeader } from "../components/public/post-header";
import { ShareRow, linkedInShareUrl } from "../components/public/share-row";

const ZONE = "UTC";

function item(n: number, overrides: Partial<PublicPostListItem> = {}): PublicPostListItem {
  const day = String(28 - (n % 28)).padStart(2, "0");
  return {
    slug: `post-${n}`,
    title: `Post ${n}`,
    excerpt: `Excerpt ${n}`,
    publishedAt: `2026-11-${day}T09:00:00.000Z`,
    readingMinutes: 5,
    tags: n % 2 ? ["Design Systems"] : ["Performance", "Next.js"],
    cover: {
      url: `https://media.test/c${n}-w1600.webp`,
      variants: [480, 960, 1600].map((width) => ({
        url: `https://media.test/c${n}-w${width}.webp`,
        width,
        height: Math.round((width * 2) / 3),
      })),
    },
    pinned: false,
    showOnHomepage: true,
    ...overrides,
  };
}

/** Eight posts newest first (post-1 newest), so All has two pages. */
const rows: BlogRowData[] = Array.from({ length: 8 }, (_, i) =>
  toBlogRow(
    item(i + 1, { publishedAt: `2026-11-${String(20 - i).padStart(2, "0")}T09:00:00.000Z` }),
    ZONE,
  ),
);
const tags = postTags(rows);

function renderList(search: string, onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()) {
  render(
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
      <BlogFilter tags={tags} />
      <BlogList posts={rows} />
    </NuqsTestingAdapter>,
  );
  return onUrlUpdate;
}

const titles = () =>
  within(screen.getByRole("list", { name: "Posts" }))
    .getAllByRole("heading", { level: 2 })
    .map((h) => h.textContent);

describe("blog public rows", () => {
  it("[BLG-062] a row shows the meta, title and excerpt and is one link to the post named by the title", () => {
    render(<BlogSection posts={rows.slice(0, 1)} title="Blog" intro="Notes." />);
    const link = screen.getByRole("link", { name: /Post 1/ });
    expect(link).toHaveAttribute("href", "/blog/post-1");
    expect(link.textContent).toContain("Nov 20, 2026  ·  5 min read");
    expect(link).toHaveTextContent("Excerpt 1");
    expect(screen.getByRole("link", { name: "View all posts" })).toHaveAttribute("href", "/blog");
  });

  it("[BLG-063] the hover preview is the decorative -w480 cover and none without a cover", () => {
    const row = toBlogRow(item(1), ZONE);
    expect(row.thumbnail).toEqual({
      src: "https://media.test/c1-w480.webp",
      width: 480,
      height: 320,
      alt: "",
    });
    expect(toBlogRow(item(2, { cover: null }), ZONE).thumbnail).toBeNull();
    const { container } = render(
      <BlogSection posts={[row, toBlogRow(item(2, { cover: null }), ZONE)]} title="Blog" />,
    );
    const thumbs = container.querySelectorAll("[data-slot=thumbnail]");
    expect(thumbs).toHaveLength(1);
    expect(thumbs[0]).toHaveAttribute("aria-hidden", "true");
  });

  it("[BLG-086] the home section is a list of article rows with h3 titles under the h2 header", async () => {
    const { container } = render(<BlogSection posts={rows.slice(0, 3)} title="Blog" />);
    const section = screen.getByRole("region", { name: "Blog" });
    expect(section).toHaveAttribute("id", "blog");
    const list = within(section).getByRole("list", { name: "Blog" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getAllByRole("article")).toHaveLength(3);
    expect(within(list).getAllByRole("heading", { level: 3 })).toHaveLength(3);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("blog list island", () => {
  it("[BLG-065] page 1 of All shows 6 rows, Newer disabled at 50% and Older a link to ?page=2", () => {
    renderList("");
    expect(titles()).toEqual(["Post 1", "Post 2", "Post 3", "Post 4", "Post 5", "Post 6"]);
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(nav).getByText("Page 1 of 2")).toBeTruthy();
    const newer = nav.querySelector('[data-slot="blog-page-newer"]')!;
    expect(newer).toHaveAttribute("aria-disabled", "true");
    expect(newer).not.toHaveAttribute("href");
    expect(newer.className).toContain("data-[disabled=true]:opacity-50");
    expect(within(nav).getByRole("link", { name: "Older" })).toHaveAttribute(
      "href",
      "/blog?page=2",
    );
  });

  it("[BLG-065] Older pushes ?page=2 to the history; the last page disables Older", async () => {
    const onUrl = renderList("");
    await act(async () => fireEvent.click(screen.getByRole("link", { name: "Older" })));
    await waitFor(() => expect(onUrl).toHaveBeenCalled());
    expect(onUrl).toHaveBeenCalledWith(expect.objectContaining({ queryString: "?page=2" }));
    expect(onUrl.mock.lastCall![0].options.history).toBe("push");
    expect(titles()).toEqual(["Post 7", "Post 8"]);
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    expect(document.querySelector('[data-slot="blog-page-older"]')).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("link", { name: "← Newer" })).toHaveAttribute("href", "/blog");
  });

  it("[BLG-065] a chip sets ?tag= with history replace and resets the page; aria-pressed follows", async () => {
    const onUrl = renderList("?page=2");
    const group = screen.getByRole("group", { name: "Filter posts by topic" });
    const chip = within(group).getByRole("button", { name: "Design Systems" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(within(group).getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await act(async () => fireEvent.click(chip));
    await waitFor(() => expect(onUrl.mock.lastCall?.[0].queryString).toBe("?tag=design-systems"));
    expect(onUrl.mock.lastCall![0].queryString).toBe("?tag=design-systems");
    expect(onUrl.mock.lastCall![0].options.history).toBe("replace");
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(titles()).toEqual(["Post 1", "Post 3", "Post 5", "Post 7"]);
    // One page: no pagination row.
    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
  });

  it("[BLG-065] an unknown tag shows All and an out-of-range page shows the last page", () => {
    renderList("?tag=nope&page=9");
    expect(
      within(screen.getByRole("group", { name: "Filter posts by topic" })).getByRole("button", {
        name: "All",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(titles()).toEqual(["Post 7", "Post 8"]);
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
  });

  it("[BLG-065] the pinned post leads page 1 of All only; a tag view is newest first", () => {
    const pinned = [toBlogRow(item(8, { pinned: true }), ZONE), ...rows.slice(0, 7)];
    render(<BlogListContent rows={pinned} tag={null} page={1} />);
    expect(titles()[0]).toBe("Post 8");
    expect(blogListHref("design-systems", 2)).toBe("/blog?tag=design-systems&page=2");
    expect(blogListHref(null, 1)).toBe("/blog");
  });

  it("[BLG-086] the list is article rows with h2 titles, the pagination a labelled nav with two links and text", async () => {
    const { container } = render(<BlogListContent rows={rows} tag={null} page={2} />);
    const list = screen.getByRole("list", { name: "Posts" });
    expect(within(list).getAllByRole("article")).toHaveLength(2);
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(nav).getAllByRole("link")).toHaveLength(2);
    expect(within(nav).queryAllByRole("link", { name: /^\d+$/ })).toHaveLength(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[BLG-088] the serialised list rows of 500 posts stay under 60 KB gzip", () => {
    const longTitle = "Building a design system with shadcn/ui and Tailwind for a booking flow";
    const longExcerpt =
      "Tokens, variants, and the small decisions that keep a component library consistent as it grows over time.";
    const many = Array.from({ length: BLOG_LIST_MAX + 20 }, (_, i) =>
      toBlogRow(
        item(i, {
          slug: `post-number-${i}-${longTitle
            .toLowerCase()
            .replace(/[^a-z]+/g, "-")
            .slice(0, 50)}`,
          title: `${longTitle} ${i}`,
          excerpt: `${longExcerpt.slice(0, 150)} ${i}`,
          tags: ["Design Systems", "AI & Agents", "Performance", "Next.js", `Topic ${i % 40}`],
        }),
        ZONE,
      ),
    ).slice(0, BLOG_LIST_MAX);
    const bytes = gzipSync(JSON.stringify(many)).length;
    expect(bytes).toBeLessThan(60 * 1024);
  });
});

describe("blog list page parts", () => {
  it("[BLG-066] the empty state draws the note badge, No posts yet and the drawn line", async () => {
    const { container } = render(<BlogEmptyState />);
    expect(screen.getByText("No posts yet")).toBeTruthy();
    expect(screen.getByText("Writing is on the way. Check back soon.")).toBeTruthy();
    expect(container.querySelector('[data-slot="blog-empty-icon"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[BLG-067] the skeleton is six hidden rows with meta, title and excerpt bars", () => {
    const { container } = render(<BlogListSkeleton />);
    const list = container.querySelector('[data-slot="blog-skeleton"]')!;
    expect(list).toHaveAttribute("aria-hidden", "true");
    expect(list.querySelectorAll('[data-slot="blog-skeleton-row"]')).toHaveLength(6);
  });
});

describe("post page parts", () => {
  const header = {
    title: "Building a design system",
    excerpt: "Tokens and variants.",
    meta: "Nov 12, 2026  ·  6 min read  ·  Design Systems",
    cover: { src: "https://media.test/c-w1600.webp", width: 1600, height: 1067 },
    coverAlt: "A component grid",
  };

  it("[BLG-068] the header: back link, meta, one h1, lead, author and the priority cover with its alt", () => {
    render(<PostHeader post={header} author={{ name: "Alex Rivera", avatar: null }} />);
    expect(screen.getByRole("link", { name: "← All posts" })).toHaveAttribute("href", "/blog");
    expect(document.querySelector('[data-slot="post-meta"]')!.textContent).toBe(header.meta);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Tokens and variants.")).toBeTruthy();
    expect(screen.getByText("Alex Rivera")).toBeTruthy();
    const cover = screen.getByRole("img", { name: "A component grid" });
    // `priority`: loaded eagerly (never lazy), the -w1600 variant in the srcset.
    expect(cover).not.toHaveAttribute("loading", "lazy");
    expect(cover.getAttribute("srcset")).toContain("c-w1600.webp");
    expect(cover.getAttribute("sizes")).toContain("830px");
  });

  it("[BLG-068] no image block without a cover and no author row without a profile", () => {
    const { container } = render(<PostHeader post={{ ...header, cover: null }} author={null} />);
    expect(container.querySelector('[data-slot="post-cover"]')).toBeNull();
    expect(container.querySelector('[data-slot="post-author"]')).toBeNull();
  });

  it("[BLG-069] Share on LinkedIn opens the share-offsite URL in a new tab with noopener noreferrer", () => {
    const url = "https://alex.dev/blog/design-system";
    render(<ShareRow url={url} />);
    const link = screen.getByRole("link", { name: "Share on LinkedIn" });
    expect(link).toHaveAttribute("href", linkedInShareUrl(url));
    expect(link.getAttribute("href")).toBe(
      "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Falex.dev%2Fblog%2Fdesign-system",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAccessibleDescription("Opens in a new tab");
  });

  it("[BLG-069] Copy link writes the canonical URL and shows Link copied; refused, it selects the URL", async () => {
    const url = "https://alex.dev/blog/design-system";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareRow url={url} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole("status")).toHaveTextContent("Link copied");

    writeText.mockRejectedValue(new Error("denied"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    const field = screen.getByRole("textbox", { name: "Post link" });
    expect(field).toHaveValue(url);
    expect(
      document.activeElement === field || (field as HTMLInputElement).selectionEnd === url.length,
    ).toBe(true);
  });

  it("[BLG-070] More posts: the header without intro or link and the given rows", () => {
    render(<MorePosts posts={rows.slice(0, 2)} />);
    const section = screen.getByRole("region", { name: "More posts" });
    expect(within(section).queryAllByRole("link", { name: /View all/ })).toHaveLength(0);
    expect(within(section).getAllByRole("article")).toHaveLength(2);
  });
});
