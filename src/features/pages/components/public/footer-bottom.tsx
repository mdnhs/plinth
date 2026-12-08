import Link from "next/link";
import { Fragment } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { FooterLink } from "../../schemas/pages";

/** An absolute http(s) URL opens in a new tab (RTE-003 rules); a site path stays in the tab. */
const isExternal = (href: string) => /^https?:\/\//i.test(href);

/*
 * Mono/Small 12 `muted-foreground`; Figma sets the line box to 16 (Chrome's `normal` is fractional), so it is pinned.
 * Each link keeps its drawn 16px box but gets a 24px hit area (WCAG 2.5.8, PGS-067): a `::before` reaching 4px above
 * and below, so nothing moves. Hover `foreground`, focus the Nav Link ring.
 */
const linkClass =
  "relative inline-flex items-center gap-space-1 rounded-xs text-mono-small before:absolute before:inset-x-0 before:-top-1 before:-bottom-1 leading-4 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:-m-px focus-visible:text-foreground focus-visible:ring-focus";

/**
 * The footer bottom row (PGS-065..PGS-067, OD-216, OD-217): Figma `63:1102` (1px `border` top across the width;
 * the 896 column), bar `63:1104` (padding 24 / 32, `space-between`): the copyright, then the legal links (gap 12,
 * 1x12 `border` separators only between two shown links, `aria-hidden`) and Back to top (12px arrow-up-01, gap 4),
 * with no separator before it. At 390 (`65:4976`) the copyright sits above the legal row with a gap of 8, padding
 * 24 / 20, and the bar grows with its content (OD-217: the drawn fixed 64 lets the lines touch the edge); the legal
 * row wraps rather than overflow at 320 (12 between wrapped lines, so the 24px hit areas of two lines do not overlap).
 */
export function FooterBottom({ copyright, legal }: { copyright: string; legal: FooterLink[] }) {
  return (
    <div data-slot="site-footer-bottom-row" className="relative w-full border-t border-border">
      <div
        data-slot="site-footer-bottom-inner"
        className="relative mx-auto w-full max-w-[896px] bg-background lg:border-x lg:border-border"
      >
        <div
          data-slot="site-footer-bar"
          className="flex flex-col items-start gap-space-2 px-space-5 py-space-6 md:flex-row md:items-center md:justify-between md:gap-space-6 md:px-space-8"
        >
          <p
            data-slot="site-footer-copyright"
            className="text-mono-small leading-4 text-muted-foreground"
          >
            {copyright}
          </p>
          <div
            data-slot="site-footer-legal-row"
            className="flex flex-wrap items-center gap-x-space-3 gap-y-space-3"
          >
            {legal.length > 0 ? (
              <nav aria-label="Legal" className="flex">
                <ul
                  data-slot="site-footer-legal"
                  className="flex flex-wrap items-center gap-x-space-3 gap-y-space-3"
                >
                  {legal.map((link, index) => (
                    <Fragment key={link.id}>
                      {index > 0 ? (
                        <li
                          aria-hidden="true"
                          data-slot="site-footer-legal-separator"
                          className="h-3 w-px bg-border"
                        />
                      ) : null}
                      <li className="flex">
                        {isExternal(link.href) ? (
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-slot="site-footer-legal-link"
                            className={linkClass}
                          >
                            {link.label}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : (
                          <Link
                            href={link.href}
                            data-slot="site-footer-legal-link"
                            className={linkClass}
                          >
                            {link.label}
                          </Link>
                        )}
                      </li>
                    </Fragment>
                  ))}
                </ul>
              </nav>
            ) : null}
            {/* PGS-066: a plain anchor (no client JavaScript); the browser scrolls and focuses the #top target. */}
            <a href="#top" data-slot="site-footer-back-to-top" className={linkClass}>
              Back to top
              <Icon name="arrow-up-01" size={12} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
