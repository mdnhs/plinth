import { Icon } from "@/shared/ui/icon/icon";

/**
 * `Blog / Empty` (BLG-066, `2062:13856`, card `56:766`): a dashed `border` box (radius xl, padding 48/0, gap 10,
 * centred) with the 44px round `muted` badge holding the 22px note-01 icon, "No posts yet" (Heading/H4) and "Writing
 * is on the way. Check back soon." (Body/Small `muted-foreground`). The drawn caption above it is a design note, not
 * page copy. The title is a paragraph: the page's heading is its H1.
 */
export function BlogEmptyState() {
  return (
    <div
      data-slot="blog-empty"
      className="flex w-full flex-col items-center gap-space-2-5 overflow-hidden rounded-xl border border-dashed border-border py-space-12 text-center"
    >
      <span
        data-slot="blog-empty-icon"
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-foreground"
      >
        <Icon name="note-01" size={22} />
      </span>
      <p data-slot="blog-empty-title" className="text-heading-h4 leading-[19px] text-foreground">
        No posts yet
      </p>
      <p data-slot="blog-empty-description" className="text-body-small text-muted-foreground">
        Writing is on the way. Check back soon.
      </p>
    </div>
  );
}
