import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { TestimonialPayload } from "../../server/public-view";
import { QuoteCard } from "./quote-card";

export type TestimonialsSectionProps = {
  /** The visible testimonials in order (TST-008) as `GET /api/testimonials` gives them. */
  items: TestimonialPayload[];
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The grid cell of card `index` of `count` (TST-063, OD-228): one card alone spans the content at every width; at md
 * (two columns) an odd last card spans both, as drawn at 768 (`125:452`); from lg (three columns) it takes one cell.
 */
function spanOf(index: number, count: number): string {
  if (count === 1) return "md:col-span-2 lg:col-span-3";
  if (index === count - 1 && count % 2 === 1) return "md:col-span-2 lg:col-span-1";
  return "";
}

/**
 * The home page Testimonials section (TST-060..TST-063): Figma 1920 `Row / Divider T` + `Row / Testimonials header`
 * + `Row / Testimonials content` (`125:328`/`125:331`/`125:343`); 1440 `2019:1979`/`2019:1980`/`2019:1983`, 768
 * `125:403`/`125:406`/`125:418`, 390 `125:478`/`125:481`/`125:493`. Header: the Section Header without an action.
 * Content: padding 0/32/48 (0/20/48 at 390), the quotes 32 below the header in one list: one column, two from md,
 * three from lg, 16 apart, the cards of a row stretched to the tallest. A server component with no client island.
 */
export function TestimonialsSection({ items, title, intro }: TestimonialsSectionProps) {
  return (
    <section id="testimonials" aria-labelledby="testimonials-title" className="scroll-mt-14">
      <HatchRow slot="testimonials-divider" />
      <PageRow slot="testimonials-header" bordered>
        <SectionHeader title={title} titleId="testimonials-title" subtitle={intro || undefined} />
      </PageRow>
      <PageRow slot="testimonials-content" className="px-space-5 pb-space-12 md:px-space-8">
        <div data-slot="testimonials-body" className="pt-space-8">
          <ul
            data-slot="testimonials-list"
            className="grid grid-cols-1 gap-space-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {items.map((item, index) => (
              <QuoteCard
                key={`${index}-${item.name}`}
                item={item}
                index={index}
                className={spanOf(index, items.length)}
              />
            ))}
          </ul>
        </div>
      </PageRow>
    </section>
  );
}
