import { BlogPostRow } from "@/shared/ui/blog-post-row";
import { postHref, type BlogRowData } from "../../lib/row";

/**
 * A list of public rows (BLG-062, BLG-086): `ul`/`li`, each `li` an `article` holding the shared `BlogPostRow` (one link
 * named by the title, the title a heading of the page's level). Stacked below 768, one line each from 768. Server
 * safe; the `/blog` island renders it too.
 */
export function BlogRows({
  rows,
  label,
  headingLevel = 3,
  slot = "blog-rows",
}: {
  rows: readonly BlogRowData[];
  label: string;
  headingLevel?: 2 | 3;
  slot?: string;
}) {
  return (
    <ul aria-label={label} data-slot={slot} className="flex w-full flex-col">
      {rows.map((row) => (
        <li key={row.slug} data-slot="blog-row">
          <article className="w-full" aria-label={row.title}>
            <BlogPostRow
              title={row.title}
              date={row.date}
              readTime={row.readTime}
              href={postHref(row.slug)}
              excerpt={row.excerpt || undefined}
              thumbnail={row.thumbnail ?? undefined}
              variant="responsive"
              headingLevel={headingLevel}
            />
          </article>
        </li>
      ))}
    </ul>
  );
}
