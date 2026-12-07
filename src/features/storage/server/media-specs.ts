import { LOGO_MAX_BYTES, LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import type { ImageVariantSpec } from "./image-pipeline";

/**
 * The organisation logo variants shared by every slice that stores a logo (EXP-011; Education reuses them): `-w128`
 * and `-w256` squares with the whole logo contained and transparent padding, so a wide or tall logo is never cut.
 * `uploadKeySchema` accepts exactly these suffixes.
 */
export const LOGO_VARIANTS: readonly ImageVariantSpec[] = LOGO_WIDTHS.map((width) => ({
  suffix: `-w${width}`,
  width,
  height: width,
  fit: "contain" as const,
}));

/**
 * The testimonial photo variants (TST-011): `-w128` and `-w256` squares, cover-cropped to fill the circle with the
 * shared pipeline's attention-biased crop (`position: "attention"`, which keeps a face in frame rather than the
 * exact centre). The logo suffixes, so `uploadKeySchema` gains no key shape.
 */
export const TESTIMONIAL_AVATAR_VARIANTS: readonly ImageVariantSpec[] = LOGO_WIDTHS.map(
  (width) => ({
    suffix: `-w${width}`,
    width,
    height: width,
    fit: "cover" as const,
  }),
);

/** The largest logo upload (EXP-010), a rasterised SVG logo included; defined once in `shared` for the browser too. */
export { LOGO_MAX_BYTES };
