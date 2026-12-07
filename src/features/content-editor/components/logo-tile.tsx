import type { ReactNode } from "react";
import Image from "next/image";
import { initialsOf } from "@/shared/ui/avatar";

const SIZES = {
  32: { box: "size-8 rounded-sm", text: "text-display-initials-s" },
  40: { box: "size-10 rounded-md", text: "text-display-initials-m" },
  44: { box: "size-11 rounded-lg", text: "text-display-initials-m" },
  48: { box: "size-12 rounded-md", text: "text-display-initials-l" },
} as const;

/**
 * A company logo or, without one, its initials on a `primary` tile (OD-95; Figma `92:1666` 40px / radius md, `108:5175` 44px / radius lg,
 * `100:5223` 48px, `100:5336` 32px / radius sm). The logo is the contained WebP variant (EXP-011), so a wide logo
 * keeps its padding.
 */
export function LogoTile({
  company,
  logoUrl,
  size,
  alt = "",
  fallback,
}: {
  company: string;
  logoUrl: string | null;
  size: keyof typeof SIZES;
  /** Empty when the company name is printed next to the tile. */
  alt?: string;
  /** Shown in the tile instead of the initials when there is no logo (a stored monogram). */
  fallback?: ReactNode;
}) {
  const s = SIZES[size];
  if (logoUrl) {
    return (
      <span data-slot="logo-tile" className={`relative flex shrink-0 overflow-hidden ${s.box}`}>
        <Image
          src={logoUrl}
          alt={alt}
          width={size}
          height={size}
          unoptimized
          className="size-full object-contain"
        />
      </span>
    );
  }
  return (
    <span
      data-slot="logo-tile"
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-primary text-primary-foreground ${s.box} ${s.text}`}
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
