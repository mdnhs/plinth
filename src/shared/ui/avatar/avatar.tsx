import Image from "next/image";
import type { ImageSource } from "@/shared/lib/image-source";
import { R2Image } from "@/shared/ui/r2-image";

type AvatarSize = 24 | 32 | 36 | 40 | 44 | 48 | 52;

type AvatarProps = {
  /** A picture; without it the initials of `name` are shown. Only `src`, `width` and `height` are used. */
  src?: ImageSource;
  /** The person's name: the accessible name and the source of the initials. */
  name: string;
  size: AvatarSize;
  /**
   * The initials fill: `brand` (`brand-muted`, the default), `warning` (`warning-subtle`, TST-062), `muted` or `blue`
   * (`tint-blue`, the Messages inbox; MSG-009, OD-256).
   */
  tint?: AvatarTint;
  /** Shown instead of `initialsOf(name)` when not blank (TST-009; the inbox's `senderInitials`, MSG-009). */
  initials?: string;
  /** The initials text style: the size's own (default) or `badge` (Label/Badge: the inbox list's 36, 95:2346). */
  initialsStyle?: "badge";
  /** The generated variant widths of a remote (R2) picture; default the profile avatar's `-w128|256|512`. */
  widths?: readonly number[];
};

export type AvatarTint = "brand" | "warning" | "muted" | "blue";

const tints: Record<AvatarTint, string> = {
  brand: "bg-brand-muted",
  warning: "bg-warning-subtle",
  muted: "bg-muted",
  blue: "bg-tint-blue",
};

/** First letters of up to two words, uppercase ("sourab ahmed" -> "SA"); "" for an empty name. */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]!.toUpperCase())
    .join("");
}

const sizes: Record<AvatarSize, string> = {
  24: "size-6 text-label-badge-small",
  32: "size-8 text-label-badge",
  36: "size-9 text-label-strong",
  40: "size-10 text-label-strong",
  // The mobile Testimonials card (TST-050, OD-232: the 44px tile of the mobile card look).
  44: "size-11 text-label-strong",
  48: "size-12 text-label-strong",
  52: "size-13 text-label-strong",
};

/*
 * Figma Avatar 115:848: a circle (radius-full) of 24 / 32 / 40 / 48 (36 and 44 in the Messages inbox, 95:2346 and
 * 95:2390, with the 40 text style). Image: the picture filling it
 * (object-fit cover, no border). Initials: `brand-muted` fill, `foreground` text centred, in Label/Badge
 * Small (24, 11 Bold), Label/Badge (32, 12 Bold) and Label/Strong (40 and 48, 14 SemiBold), as the nodes
 * show (not the Display/Initials styles). `tint` swaps the fill: `warning-subtle` and `muted` for the Testimonials
 * cards (125:360..125:380), `tint-blue`, `muted` and `warning-subtle` for the Messages inbox (`116:5621`, OD-256);
 * `initials` overrides the derived letters. The circle is `role="img"` named after `name`; the picture and the
 * letters inside are presentational. When the person's name is printed next to the avatar, hide the avatar
 * from assistive tech at the call site (`aria-hidden`) so the name is not read twice.
 */
export function Avatar({
  src,
  name,
  size,
  tint = "brand",
  initials,
  initialsStyle,
  widths,
}: AvatarProps) {
  // An empty name must not give an empty accessible name: "?" initials and the generic name "Avatar".
  const label = name.trim() || "Avatar";
  return (
    <span
      data-slot="avatar"
      role="img"
      aria-label={label}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full whitespace-nowrap text-foreground forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText] ${initialsStyle === "badge" ? sizes[size].replace(/text-\S+/, "text-label-badge") : sizes[size]} ${src ? "" : tints[tint]}`}
    >
      {src ? (
        <>
          {src.src.startsWith("/") ? (
            <Image
              src={src.src}
              width={src.width}
              height={src.height}
              alt=""
              sizes={`${size}px`}
              className="size-full rounded-full object-cover"
            />
          ) : (
            // Remote (R2) pictures need the variant loader, which only a client component may hold.
            <R2Image
              src={src.src}
              widths={widths}
              width={src.width}
              height={src.height}
              alt=""
              sizes={`${size}px`}
              className="size-full rounded-full object-cover"
            />
          )}
        </>
      ) : (
        initials?.trim() || initialsOf(name) || "?"
      )}
    </span>
  );
}
