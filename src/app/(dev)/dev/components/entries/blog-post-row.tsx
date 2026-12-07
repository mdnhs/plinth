import { BlogPostRow } from "@/shared/ui/blog-post-row";

// Figma Blog Post Row 60:377: Default 41:236 (830x115) and Hover 60:370. The Hover render (830x155) is the
// muted row at y=24 (115 high) with the rotated thumbnail sticking out above and below, so the fixture
// pads 23px above and shifts the row 0.22px with a transform (Figma's row starts at y=23.2;
// The last render row (y=154) is a 75% `border` line (an artifact of the Figma export, reproduced by the
// frame's ::after). Chrome snaps layout boxes to whole pixels, a transform keeps the blended edge rows: the render shows its top edge and border row half-covered). Edge case 58:394: a very long title and excerpt stay on one line.
const thumbnail = {
  src: "/design-system/blog-thumbnail.png",
  width: 1536,
  height: 1024,
  alt: "",
};
const href = "/dev/components#blog-post-row";

export function BlogPostRowEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="blog-post-row-default" className="w-[830px]">
        <BlogPostRow
          title="Post title"
          date="Nov 12, 2026"
          readTime="6 min read"
          href={href}
          excerpt="Excerpt"
          thumbnail={thumbnail}
        />
      </div>
      <div
        data-figma="blog-post-row-hover"
        className="relative h-[155px] w-[830px] bg-background pt-[23px] after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border after:opacity-75 [&>a]:translate-y-[0.22px]"
      >
        <BlogPostRow
          title="Post title"
          date="Nov 12, 2026"
          readTime="6 min read"
          href={href}
          excerpt="Excerpt"
          thumbnail={thumbnail}
        />
      </div>
      <div data-figma="blog-post-row-plain" className="w-[830px]">
        <BlogPostRow
          title="Post without a thumbnail"
          date="Oct 01, 2026"
          readTime="3 min read"
          href={href}
        />
      </div>
      {/* The 390 row 65:2238 (350x161): title and excerpt on two lines each, then an ellipsis. */}
      <div data-figma="blog-post-row-stacked" className="w-[350px] bg-background">
        <BlogPostRow
          variant="stacked"
          title="Building a design system with shadcn/ui and Tailwind"
          date="Nov 12, 2026"
          readTime="6 min read"
          href={href}
          excerpt="Tokens, variants, and the small decisions that keep a component library consistent as it grows."
          thumbnail={thumbnail}
        />
      </div>
      <div data-figma="blog-post-row-long" className="w-[832px]">
        <BlogPostRow
          title="A very long blog post title that keeps going to show how the row truncates instead of wrapping onto a second line"
          date="Aug 02, 2026"
          readTime="12 min read"
          href={href}
          excerpt="Excerpts are clamped to one line as well, so every row keeps the same height in the list view of the page."
          thumbnail={thumbnail}
        />
      </div>
    </div>
  );
}
