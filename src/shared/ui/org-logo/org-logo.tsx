import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { initialsOf } from "@/shared/ui/avatar";
import { R2Image } from "@/shared/ui/r2-image";

const SIZES = {
  40: "size-10 text-display-initials-m",
  56: "size-14 text-display-initials-l",
} as const;

/**
 * A public organisation logo tile (moved from Experience's `CompanyLogo`): 40px on the Experience timeline rail
 * (`2019:1890`), 56px on the detail page (`2019:2823`); 1px `border`, radius lg. The logo is the contained WebP
 * variant (EXP-011) through the logo variant loader; without a logo the name's initials on a `primary` tile (OD-95,
 * edge case `58:356`). Decorative: the organisation name is printed next to it.
 */
export function OrgLogo({
  name,
  logoUrl,
  size,
  slot,
}: {
  name: string;
  logoUrl: string | null;
  size: keyof typeof SIZES;
  slot: string;
}) {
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
          className="size-full object-contain"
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
      {initialsOf(name || "?")}
    </span>
  );
}
