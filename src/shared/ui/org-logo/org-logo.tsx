import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { R2Image } from "@/shared/ui/r2-image";

/** Plain tiles: the logo fills the bordered tile (Experience rail `2019:1890` 40, detail page `2019:2823` 56). */
const SIZES = {
  40: "size-10 text-display-initials-m",
  56: "size-14 text-display-initials-l",
} as const;

/**
 * Padded institution frames (Education): a `background` tile with a 1px `border` and radius lg holding the logo
 * inset. `institution` is drawn 56 with a 40 logo from 768 (`2019:2532`, `65:4118`) and 48 with a 35 logo at 390
 * (`65:2222`); `institution-small` (Course and Certificate, EDU-063, undrawn: OD-162) is a 40 frame with a 28 logo.
 */
const FRAMES = {
  institution: {
    frame: "size-12 md:size-14",
    inner: "size-[35px] md:size-10",
    text: "text-display-initials-s md:text-display-initials-m",
    width: 40,
    sizes: "(min-width: 768px) 40px, 35px",
  },
  "institution-small": {
    frame: "size-10",
    inner: "size-7",
    text: "text-display-initials-s",
    width: 28,
    sizes: "28px",
  },
} as const;

export type OrgLogoSize = keyof typeof SIZES | keyof typeof FRAMES;

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function firstGrapheme(word: string): string {
  if (segmenter) {
    for (const { segment } of segmenter.segment(word)) return segment;
  }
  return Array.from(word)[0] ?? "";
}

/**
 * The initials of an organisation name: the first grapheme of up to two words, upper-cased (OD-95). A grapheme, not
 * a code point, so a Bengali or Devanagari name keeps its vowel sign (`বাংলা` gives `বা`, not a bare `ব`).
 */
export function orgInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => firstGrapheme(word).toUpperCase())
    .join("");
  return initials || "?";
}

/**
 * A public organisation logo tile. The logo is the contained WebP variant (EXP-011, EDU-011) through the logo
 * variant loader; without a logo the name's initials on a `primary` tile (OD-95, edge case `58:356`). Decorative:
 * the organisation name is printed next to it.
 */
export function OrgLogo({
  name,
  logoUrl,
  size,
  slot,
}: {
  name: string;
  logoUrl: string | null;
  size: OrgLogoSize;
  slot: string;
}) {
  if (size === "institution" || size === "institution-small") {
    const f = FRAMES[size];
    return (
      <span
        data-slot={slot}
        aria-hidden="true"
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background ${f.frame}`}
      >
        {logoUrl ? (
          <span
            data-slot={`${slot}-image`}
            className="relative size-full shrink-0 overflow-hidden"
          >
            <R2Image
              src={logoUrl}
              widths={LOGO_WIDTHS}
              width={f.width}
              height={f.width}
              alt=""
              sizes={f.sizes}
              className="size-full object-cover"
            />
          </span>
        ) : (
          // OD-173: the initials tile (OD-95 look) inset in the drawn padded frame, radius sm (6).
          <span
            data-slot={`${slot}-initials`}
            className={`flex shrink-0 items-center justify-center rounded-sm bg-primary text-primary-foreground ${f.inner} ${f.text}`}
          >
            {orgInitials(name)}
          </span>
        )}
      </span>
    );
  }
  const box = `relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border ${SIZES[size]}`;
  if (logoUrl) {
    return (
      <span data-slot={slot} className={`${box} bg-background`}>
        <R2Image
          src={logoUrl}
          widths={LOGO_WIDTHS}
          width={size}
          height={size}
          alt=""
          sizes={`${size}px`}
          className="size-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      data-slot={slot}
      aria-hidden="true"
      className={`${box} bg-primary text-primary-foreground`}
    >
      {orgInitials(name)}
    </span>
  );
}
