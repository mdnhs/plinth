import { PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { BlogRowData } from "../../lib/row";
import { BlogRows } from "./blog-rows";

/**
 * More posts (BLG-070, OD-199): `Row / More posts header` (1440 `2019:3186`, the Section Header "More posts", no intro,
 * no link, full-width top and bottom rules) and `Row / More posts` (`2019:3189`, padding 8/32/40, 8/20/40 at 390) with up to 2
 * rows. Left out by the page when there is no other public post. `disabled` makes the rows inert (the admin preview,
 * BLG-044).
 */
export function MorePosts({
  posts,
  disabled = false,
}: {
  posts: BlogRowData[];
  disabled?: boolean;
}) {
  return (
    <section
      data-slot="more-posts"
      aria-labelledby="more-posts-title"
      {...(disabled ? { inert: true, "aria-disabled": true } : {})}
    >
      {/* The header row is 86 high in every frame: the 84 Section Header between full-width top and bottom rules. */}
      <div className="border-t border-border">
        <PageRow slot="more-posts-header" bordered>
          <SectionHeader title="More posts" titleId="more-posts-title" />
        </PageRow>
      </div>
      <PageRow slot="more-posts" className="px-space-5 pt-space-2 pb-space-10 md:px-space-8">
        <BlogRows rows={posts} label="More posts" slot="more-posts-rows" />
      </PageRow>
    </section>
  );
}
