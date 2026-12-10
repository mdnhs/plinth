import { LOGO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { R2Image } from "@/shared/ui/r2-image";
import { monogramSize } from "../../lib/format";
import type { PublicTechnology } from "../../schemas/tech-stack";

export type TechPillProps = {
  /** One visible technology as `GET /api/tech-stack` gives it (TEC-021, TEC-022); `monogram` is the display one. */
  item: PublicTechnology;
  /** Show names (OD-175); off keeps the name as visually hidden text and as the `title` (TEC-063). */
  showName?: boolean;
  /** Grayscale until hover (OD-175): logos only, lifted while the group is hovered or holds focus (TEC-063). */
  grayscale?: boolean;
};

/**
 * One technology pill (TEC-062): Figma `Tech / React` (`2019:2432`), `Tech / Next.js` (`2019:2428`), `Tech / REST
 * APIs` (`2019:2478`). `background` fill, 1px `border`, radius md (8), padding 8 / 12 / 8 / 10, gap 8; the 20px logo
 * (decorative: the name is printed) or the 20px `primary` monogram tile (radius xs 4, Mono/Micro 9, Mono/Nano 7 for
 * three graphemes; at least 20 wide, so two wide graphemes such as Bengali widen it instead of clipping), then the name in Label/Small, never truncated (a long name widens the pill and wraps). With names
 * off (undrawn, OD-175) the pill is the logo or tile with 8 all round. A server component (the About slice reuses it).
 */
export function TechPill({ item, showName = true, grayscale = false }: TechPillProps) {
  const size = monogramSize(item.monogram);
  return (
    <li
      data-slot="tech-pill"
      title={showName ? undefined : item.name}
      className={`group/pill flex max-w-full shrink-0 items-center gap-space-2 rounded-md border border-border bg-background transition-[border-color,background-color,box-shadow] duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-ring hover:bg-muted/60 hover:shadow-xs ${showName ? "py-space-2 pr-space-3 pl-[10px]" : "p-space-2"
        }`}
    >
      {item.logo ? (
        <R2Image
          data-slot="tech-pill-logo"
          src={item.logo.url}
          widths={LOGO_WIDTHS}
          width={20}
          height={20}
          sizes="20px"
          alt=""
          className={`size-5 shrink-0 object-contain transition-[filter,transform] duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/pill:scale-110 motion-reduce:transition-none ${grayscale
            ? "grayscale group-hover/tech:grayscale-0 group-focus-within/tech:grayscale-0"
            : ""
            }`}
        />
      ) : (
        <span
          data-slot="tech-pill-monogram"
          aria-hidden="true"
          className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-xs px-px bg-primary whitespace-nowrap text-primary-foreground transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/pill:scale-110 motion-reduce:transition-none ${size === "nano" ? "text-mono-nano" : "text-mono-micro"
            }`}
        >
          {item.monogram}
        </span>
      )}
      <span
        data-slot="tech-pill-label"
        className={showName ? "min-w-0 text-label-small break-words text-foreground" : "sr-only"}
      >
        {item.name}
      </span>
    </li>
  );
}
