import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { PageRow } from "@/shared/ui/page-row";
import type { NotFoundCopy } from "../../schemas/pages";

/**
 * The public 404 (PGS-070, PGS-071, OD-218): the navbar row (passed in, OD-109), then `Row / 404` (`63:1069`; 1440
 * `2019:3240`, 768 `73:1385`, 390 `65:4951`): the 896 column, padding 96 top / 112 bottom / 32 sides (20 at 390),
 * a centred column with gap 16:
 * - the numeral "404" (Display/404 220 / 200 at 768 / 140 at 390), decorative (`aria-hidden`), a `foreground`
 *   vertical gradient (Figma hard-codes #09090b, OD-218), so it follows Dark;
 * - the title (Heading/H2 30 `foreground`), the page's one `h1`; the message (Body/Default 15/24
 *   `foreground-secondary`); both from `getNotFoundCopy()`;
 * Figma rounds each text line box to whole pixels (220 x 0.88 = 193.6 → 194), so the numeral's line height is rounded.
 * - the actions (padding-top 12, gap 8, wrapping; at least the drawn 52 high, so the row keeps its height without the
 *   40px Outline button): "Back home" (Primary, trailing arrow-right-02) and "Contact me"
 *   (Outline, arrow-right-02) only while the contact link hook answers (PGS-064); alone, Back home is centred.
 * The hatch divider and the footer follow (rendered by the caller).
 */
export function NotFoundView({
  copy,
  contactHref,
  navbar,
}: {
  copy: NotFoundCopy;
  contactHref: string | null;
  navbar: ReactNode;
}) {
  return (
    <>
      {navbar}
      <main>
        <PageRow
          slot="not-found"
          className="flex flex-col items-center gap-space-4 px-space-5 pt-24 pb-28 text-center md:px-space-8"
        >
          <p
            aria-hidden="true"
            data-slot="not-found-numeral"
            className="bg-linear-to-b from-foreground via-[color-mix(in_oklab,var(--foreground)_85%,transparent)] via-40% to-[color-mix(in_oklab,var(--foreground)_0%,transparent)] bg-clip-text text-display-404-mobile whitespace-nowrap text-transparent md:text-display-404-tablet lg:text-display-404-desktop [line-height:round(0.88em,1px)]!"
          >
            404
          </p>
          {/* -mx-px: Chrome sets the drawn title 350.45 wide, 0.45 over the 350 column at 390 (Figma's box is 344), so
              it would wrap; one pixel of each padding lets it stay on one line, centred as drawn. */}
          <h1
            data-slot="not-found-title"
            className="-mx-px text-heading-h2 leading-9 text-foreground"
          >
            {copy.title}
          </h1>
          <p data-slot="not-found-message" className="text-body-default text-foreground-secondary">
            {copy.message}
          </p>
          <div
            data-slot="not-found-actions"
            className="flex min-h-[52px] flex-wrap items-start justify-center gap-space-2 pt-space-3"
          >
            <Button asChild variant="primary">
              <Link href="/" data-slot="not-found-home">
                Back home
                <Icon name="arrow-right-02" size={16} />
              </Link>
            </Button>
            {contactHref ? (
              <Button asChild variant="outline">
                <Link href={contactHref} data-slot="not-found-contact">
                  Contact me
                  <Icon name="arrow-right-02" size={16} />
                </Link>
              </Button>
            ) : null}
          </div>
        </PageRow>
      </main>
    </>
  );
}
