import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { Avatar } from "@/shared/ui/avatar";
import { avatarTint } from "../../lib/format";
import type { TestimonialPayload } from "../../server/public-view";

export type QuoteCardProps = {
  /** One visible testimonial as `GET /api/testimonials` gives it (TST-021, TST-022). */
  item: TestimonialPayload;
  /** The display index: picks the initials tint (TST-009). */
  index: number;
  /** Grid placement classes of the list item (TST-063). */
  className?: string;
};

/**
 * One quote card (TST-062): Figma 1920 `125:357` (`125:367`, `125:377`; 1440 `2019:1988`, 768 `125:432`, 390
 * `125:507`). `background` fill, 1px `border`, radius xl 14, padding 20, a column with the author at the bottom (cards
 * in a row stretch to the tallest). Top: gap 8, 16 below; the decorative "“" in Display/Quote mark `border-strong`,
 * the quote in Body/Default `foreground-secondary`, never truncated. Author: gap 10, centred; the 40px Avatar (the
 * photo's `-w128|256` variants, else the initials in the tint of the index; hidden from assistive tech, the name is
 * printed), the name in Label/Strong over the role line in Caption, 2 apart (the role line wraps, `125:376`, and is
 * left out when empty). A server component: an `li` holding a `figure` (TST-086).
 */
export function QuoteCard({ item, index, className = "" }: QuoteCardProps) {
  return (
    <li data-slot="quote-card-item" className={`flex min-w-0 ${className}`}>
      <figure
        data-slot="quote-card"
        className="flex w-full min-w-0 flex-col justify-between rounded-xl border border-border bg-background p-space-5 transition-[border-color,box-shadow] duration-300 hover:border-border-strong hover:shadow-xs"
      >
        <div data-slot="quote-card-top" className="flex flex-col gap-space-2 pb-space-4">
          <span
            data-slot="quote-card-mark"
            aria-hidden="true"
            className="block self-start text-display-quote text-border-strong"
          >
            “
          </span>
          <blockquote
            data-slot="quote-card-quote"
            className="text-body-default break-words text-foreground-secondary"
          >
            {item.quote}
          </blockquote>
        </div>
        <figcaption data-slot="quote-card-author" className="flex items-center gap-[10px]">
          <span aria-hidden="true" className="flex shrink-0">
            <Avatar
              name={item.name}
              size={40}
              tint={avatarTint(index)}
              initials={item.initials}
              widths={LOGO_WIDTHS}
              src={
                item.avatar ? { src: item.avatar.url, width: 128, height: 128, alt: "" } : undefined
              }
            />
          </span>
          <span data-slot="quote-card-who" className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span
              data-slot="quote-card-name"
              className="text-label-strong leading-[19px] break-words text-foreground"
            >
              {item.name}
            </span>
            {item.roleLine ? (
              <span
                data-slot="quote-card-role"
                className="text-caption leading-4 break-words text-muted-foreground"
              >
                {item.roleLine}
              </span>
            ) : null}
          </span>
        </figcaption>
      </figure>
    </li>
  );
}
