import type { CSSProperties } from "react";
import { Rise } from "@/shared/ui/motion-in";

/**
 * Average advance of a Bricolage Grotesque Bold glyph in em, with headroom (the drawn "Alex" and "Rivera" measure
 * 0.46 and 0.44 at 169px; wide capitals reach about 0.6). Only used to scale a long line down, never up.
 */
const ADVANCE_EM = 0.62;

/**
 * The footer wordmark (PGS-061, OD-214): Figma `63:1090` (1920/1440: Display/Wordmark/Desktop 169, padding 56 / 32 /
 * 48), `73:1396` (768: 160, the same padding), `65:4962` (390: Display/Wordmark/Mobile 77, padding 40 / 20 / 28).
 * Line height 0.88 rounded to whole pixels per line as Figma does (148.72 → 149), tracking -2% (-3.38 at 169). Each
 * line is a `foreground` vertical gradient (100% → 85% at 40% → 0%) clipped to the text, so it follows Dark. The lines are decorative (`aria-hidden`); the full text is read once
 * as visually hidden text. A long line never truncates or wraps: its size is `min(drawn, column / characters)`
 * through the 896 column's container width (`@container` on the row's inner column).
 */
export function FooterWordmark({ lines }: { lines: string[] }) {
  const longest = Math.max(1, ...lines.map((line) => [...line].length));
  return (
    <div
      data-slot="site-footer-wordmark"
      style={{ "--wordmark-chars": longest * ADVANCE_EM } as CSSProperties}
      className="flex w-full flex-col items-start overflow-hidden px-space-5 pt-space-10 pb-space-7 font-display leading-[0.88] font-bold tracking-[-0.02em] whitespace-nowrap [font-size:min(77px,calc((100cqi-40px)/var(--wordmark-chars)))] [font-variation-settings:'opsz'_14,'wdth'_100] md:px-space-8 md:pt-space-14 md:pb-space-12 md:[font-size:min(160px,calc((100cqi-64px)/var(--wordmark-chars)))] lg:[font-size:min(169px,calc((100cqi-64px)/var(--wordmark-chars)))]"
    >
      <span aria-hidden="true" className="flex flex-col items-start">
        {lines.map((line, index) => (
          <Rise
            key={index}
            delay={index * 0.12}
            data-slot="site-footer-wordmark-line"
            className="block [line-height:round(0.88em,1px)] bg-linear-to-b from-foreground via-[color-mix(in_oklab,var(--foreground)_85%,transparent)] via-40% to-[color-mix(in_oklab,var(--foreground)_0%,transparent)] bg-clip-text text-transparent"
          >
            {line}
          </Rise>
        ))}
      </span>
      <span className="sr-only">{lines.join(" ")}</span>
    </div>
  );
}
