import type { ReactNode } from "react";
import Image from "next/image";
import { initialsOf } from "@/shared/ui/avatar";

const SIZES = {
  32: { size: "size-8", radius: "rounded-sm", text: "text-display-initials-s" },
  40: { size: "size-10", radius: "rounded-md", text: "text-display-initials-m" },
  44: { size: "size-11", radius: "rounded-lg", text: "text-display-initials-m" },
  48: { size: "size-12", radius: "rounded-md", text: "text-display-initials-l" },
} as const;

export type LogoTileShape = "square" | "circle";

/**
 * A company logo or, without one, its initials on a `primary` tile (OD-95; Figma `92:1666` 40px / radius md, `108:5175` 44px / radius lg,
 * `100:5223` 48px, `100:5336` 32px / radius sm). The logo is the contained WebP variant (EXP-011), so a wide logo
 * keeps its padding. The `circle` shape (a person's photo, TST-035) is a `radius-full` tile whose picture is
 * cover-cropped instead.
 */
export function LogoTile({
  company,
  logoUrl,
  size,
  alt = "",
  fallback,
  shape = "square",
}: {
  company: string;
  logoUrl: string | null;
  size: keyof typeof SIZES;
  /** Empty when the company name is printed next to the tile. */
  alt?: string;
  /** Shown in the tile instead of the initials when there is no logo (a stored monogram). */
  fallback?: ReactNode;
  /** `square` (the default, a company logo) or `circle` (a person's photo, cover-cropped). */
  shape?: LogoTileShape;
}) {
  const s = SIZES[size];
  const circle = shape === "circle";
  const box = `${s.size} ${circle ? "rounded-full" : s.radius}`;
  if (logoUrl) {
    return (
      <span data-slot="logo-tile" className={`relative flex shrink-0 overflow-hidden ${box}`}>
        <Image
          src={logoUrl}
          alt={alt}
          width={size}
          height={size}
          unoptimized
          className={`size-full ${circle ? "object-cover" : "object-contain"}`}
        />
      </span>
    );
  }
  return (
    <span
      data-slot="logo-tile"
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-primary text-primary-foreground ${box} ${s.text}`}
    >
      {/* `||`: an empty fallback (no stored monogram) falls back to the initials, never an empty tile. */}
      {fallback || initialsOf(company || "?")}
    </span>
  );
}

/** The smallest logo variant at least `px` wide (`-w128` / `-w256`), else the stored key. */
export function logoVariantKey(
  logoKey: string | null,
  variants: readonly { key: string; width: number }[],
  px: number,
): string | null {
  if (!logoKey) return null;
  const sorted = [...variants].sort((a, b) => a.width - b.width);
  return sorted.find((v) => v.width >= px)?.key ?? sorted.at(-1)?.key ?? logoKey;
}
