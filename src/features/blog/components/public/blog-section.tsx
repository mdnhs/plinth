import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { BlogRowData } from "../../lib/row";
import { BlogRows } from "./blog-rows";

export type BlogSectionProps = {
  posts: BlogRowData[];
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home page Blog section (BLG-060, BLG-061): Figma 1920 `54:3746`/`54:3748`, 1440 `2019:2543`/`2019:2546`, 768
 * `65:4127`/`65:4130`, 390 `65:2231`/`65:2234`. Header: the Section Header with "View all posts ↗" to `/blog` and a
 * full-width bottom rule. Content: padding 8/32/48 (8/20/48 at 390), up to 3 rows (BLG-012), stacked at 390.
 */
export function BlogSection({ posts, title, intro }: BlogSectionProps) {
  return (
    <section id="blog" aria-labelledby="blog-title" className="scroll-mt-14">
      <HatchRow slot="blog-divider" />
      <PageRow slot="blog-header" bordered>
        <SectionHeader
          title={title}
          titleId="blog-title"
          subtitle={intro || undefined}
          action={{ label: "View all posts", href: "/blog" }}
        />
      </PageRow>
      <PageRow slot="blog-content" className="px-space-5 pt-space-2 pb-space-12 md:px-space-8">
        <BlogRows rows={posts} label={title} slot="blog-section-rows" />
      </PageRow>
    </section>
  );
}
